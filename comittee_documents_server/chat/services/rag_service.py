import os
import re
import numpy as np
from openai import OpenAI
from documents.models import Chunk
from pgvector.django import CosineDistance
from documents.services.text_embeddings import TextEmbeddings
from .query_parser import QueryParserService
from django.db.models import Q, Max, Min, Count

class RAGService:
    def __init__(self):
        self.query_parser = QueryParserService()
        self.embedding_service = TextEmbeddings()
        self.llm_client = OpenAI(
            base_url="https://openrouter.ai/api/v1",
            api_key=os.environ.get("OPENROUTER_API_KEY"),
        )

    def retrieve_relevant_chunks(self, user_query: str):
        # "Self-Querying"
        filters = self.query_parser.extract_filters(user_query)
        print(f"\n[DEBUG] Extracted Filters: Courses={filters.specific_courses}, Subjects={filters.general_subjects}, StartDate={filters.start_date}, EndDate={filters.end_date}, BroadQuery={filters.is_broad_query}")

        query_vector = self.embedding_service.text_embeddings_query(user_query)
        if len(query_vector) == 0:
            raise Exception("Failed to generate embedding for query.")

        normalized_query_vector = self._normalize_embeddings(query_vector)

        normalized_query_vector_list = normalized_query_vector.tolist()


        # Start with all chunks
        qs = Chunk.objects.all().select_related('document').prefetch_related('mentioned_courses')

        # Apply Database Filters
        if filters.specific_courses or filters.general_subjects:
            subject_q = Q()
            
            for course in filters.specific_courses:
                subject_q |= Q(
                    mentioned_courses__subject=course.subject, 
                    mentioned_courses__number=course.number
                )
                
            for subj in filters.general_subjects:
                subject_q |= Q(mentioned_courses__subject=subj) | Q(mentioned_subjects__contains=[subj])
            
            qs = qs.filter(subject_q)

        if filters.specific_date:
            qs = qs.filter(document__meeting_date=filters.specific_date)
        else:
            if filters.start_date:
                qs = qs.filter(document__meeting_date__gte=filters.start_date)
            if filters.end_date:
                qs = qs.filter(document__meeting_date__lte=filters.end_date)

        qs = qs.distinct()

        dynamic_top_k = 40 if filters.is_broad_query else 5
        distance_threshold = 0.85 if filters.is_broad_query else 0.70

        # Vector Search
        results = qs.alias(
            distance=CosineDistance('embedding', normalized_query_vector_list)
        ).filter(distance__lte=distance_threshold).order_by('distance')[:dynamic_top_k]

        return results
    
    def _contextualize_query(self, user_query: str, chat_history: list) -> str:
        """Rewrite a follow-up query into a standalone search query using conversation history."""
        try:
            system_content = (
                "Given the conversation history and a follow-up question, "
                "rewrite the follow-up into a standalone search query. "
                "Return only the rewritten query, nothing else. "
                
                "CRITICAL RULES: "
                "1. DATES: If the previous assistant response mentioned a specific date, "
                "and the user refers to it (e.g., 'that day', 'then', 'those minutes'), "
                "you MUST include that specific date in your rewritten query. "
                "2. TOPIC SHIFTS: If the user's new question introduces a DIFFERENT course/subject, "
                "or asks a BROAD general question (e.g., 'Summarize 2025', 'What were all decisions?'), "
                "DO NOT include courses or subjects from previous turns. Drop them entirely from the rewritten query. "
                "3. FOLLOW-UPS: ONLY carry over a previous course or subject if the user uses a pronoun "
                "(e.g., 'Who taught it?', 'Did that class get approved?') or clearly implies they are "
                "still asking about the exact same specific topic."
            )
            
            response = self.llm_client.chat.completions.create(
                model=os.environ.get("OPEN_ROUTER_THINKING_MODEL_2"),
                messages=[
                    {"role": "system", "content": system_content},
                    *chat_history,
                    {"role": "user", "content": user_query}
                ],
                temperature=0.0,
                max_tokens=100,
            )
            return response.choices[0].message.content.strip()
        except Exception:
            return user_query

    def generate_answer(self, user_query: str, chat_history: list = None):
        """Retrieves chunks and generates an LLM answer with strict citations.

        chat_history: list of {"role": "user"|"assistant", "content": str} from prior turns.
        """

        # Contextualize the query if there is prior conversation history
        retrieval_query = self._contextualize_query(user_query, chat_history) if chat_history else user_query
        filters = self.query_parser.extract_filters(retrieval_query)

        # Check for Hybrid Metadata Mode
        if filters.metadata_intent:
            metadata_answer = self._handle_metadata_query(filters)
            if metadata_answer:
                return {
                    "answer": metadata_answer,
                    "sources": []
                }
            
        # Retrieve the top chunks using the contextualized query
        chunks = self.retrieve_relevant_chunks(retrieval_query)

        print(f"\n[DEBUG] LLM was given {len(chunks)} chunks to read.")

        if not chunks:
            return {
                "answer": "I couldn't find any information regarding that in the committee minutes.",
                "sources": []
            }

        # Format Context and Tracking Sources
        context_texts = []
        sources = []

        for idx, chunk in enumerate(chunks):
            source_id = idx + 1

            context_texts.append(
                f"Source [{source_id}]:\n"
                f"Document: {chunk.document.filename}\n"
                f"Date: {chunk.document.meeting_date}\n"
                f"Text: {chunk.text}"
            )

            sources.append({
                "id": source_id,
                "document_id": str(chunk.document.document_id),
                "filename": chunk.document.filename,
                "file_url": chunk.document.file_url,
                "meeting_date": str(chunk.document.meeting_date) if chunk.document.meeting_date else "Unknown Date",
                "chunk_index": chunk.chunk_index
            })

        context_block = "\n\n".join(context_texts)

        prompt = f"""
        You are an expert academic assistant analyzing university committee minutes.
        Answer the user's question using ONLY the provided context. 
        
        CRITICAL INSTRUCTIONS: 
        1. CITATIONS: When you state a fact from the context, you MUST cite the source using its bracketed number, like this: [1] or [2].
        2. TEMPORAL CONTEXT: When encountering relative time phrases in the text (like "next year"), you MUST contextualize them using the 'Date' provided for that specific source.
        3. SYNTHESIS & SUMMARIZATION: If the user asks for a summary, main trends, or overarching decisions, you ARE ALLOWED and ENCOURAGED to synthesize information across multiple sources to identify themes. You do not need to find an exact sentence stating the "trend"; deduce it logically from the provided text.
        
        Do not use external knowledge. If the context does not contain the answer, say "I cannot answer this based on the provided documents. Also, include in which document the question answer was present"

        Context:
        {context_block}

        User Question:
        {user_query}
        """

        messages = [{"role": "system", "content": prompt}]
        if chat_history:
            messages.extend(chat_history)
        messages.append({"role": "user", "content": user_query})

        try:
            response = self.llm_client.chat.completions.create(
                model=os.environ.get("OPEN_ROUTER_THINKING_MODEL_2"),
                messages=messages,
                temperature=0.3
            )
            answer = response.choices[0].message.content

            bracket_contents = re.findall(r'\[(.*?)\]', answer)
            cited_ids = set()
            for content in bracket_contents:
                nums = re.findall(r'\d+', content)
                cited_ids.update(nums)

            used_sources = [s for s in sources if str(s["id"]) in cited_ids]

            return {
                "answer": answer,
                "sources": used_sources
            }
        except Exception as e:
            raise Exception(f"LLM Generation failed: {e}")
    

    def generate_title(self, user_query: str) -> str:
        """Generate a short descriptive title from the user's first message."""
        try:
            response = self.llm_client.chat.completions.create(
                model=os.environ.get("OPEN_ROUTER_THINKING_MODEL_1"),
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "Generate a concise 4-6 word title summarizing the user's question. "
                            "The title must be complete and make sense on its own. "
                            "Return ONLY the title — no punctuation, quotes, or explanation. "
                            "If the input is gibberish or too vague to summarize, reply with exactly: FALLBACK"
                        )
                    },
                    {"role": "user", "content": user_query}
                ],
                temperature=0.3,
                max_tokens=40,
            )
            title = response.choices[0].message.content.strip()
            if not title or title == "FALLBACK" or len(title) < 3:
                return self._word_truncate(user_query, 60)
            return title
        except Exception:
            return self._word_truncate(user_query, 60)

    def _word_truncate(self, text: str, max_len: int) -> str:
        if len(text) <= max_len:
            return text
        return text[:max_len].rsplit(' ', 1)[0].rstrip('.,;:?!')

    def _normalize_embeddings(self,text_embeddings):
        norm = np.linalg.norm(text_embeddings)
        if norm == 0:
            return text_embeddings
        return text_embeddings / norm
    
    def _handle_metadata_query(self, filters):
        """Executes direct Django ORM queries for metadata questions."""
        from documents.models import Document, Course
        
        if filters.metadata_intent == "LATEST_MEETING":
            latest = Document.objects.aggregate(Max('meeting_date'))['meeting_date__max']
            return f"The latest meeting recorded in the database took place on {latest}."
        
        if filters.metadata_intent == "EARLIEST_MEETING":
            earliest = Document.objects.aggregate(Min('meeting_date'))['meeting_date__min']
            return f"The earliest meeting recorded in the database is from {earliest}."

        if filters.metadata_intent == "COUNT_MEETINGS":
            count = Document.objects.count()
            return f"There are currently {count} meeting minutes stored in the database."

        if filters.metadata_intent == "MEMBER_ATTENDANCE" and filters.target_person:
            docs = Document.objects.filter(present_members__contains=[filters.target_person]).order_by('-meeting_date')
            if docs.exists():
                dates = [str(d.meeting_date) for d in docs[:5]]
                return f"{filters.target_person} was present at {docs.count()} meetings, including: {', '.join(dates)}."
            return f"I could not find any records of {filters.target_person} attending the meetings in the database."

        if filters.metadata_intent == "COURSE_CATALOG":
            courses = Course.objects.all()[:10]
            count = Course.objects.count()
            course_list = ", ".join([f"{c.subject} {c.number}" for c in courses])
            return f"There are {count} courses in the database. Examples include: {course_list}."

        return None