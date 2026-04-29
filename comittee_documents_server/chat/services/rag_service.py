import os
import re
import time
import numpy as np
from openai import OpenAI
from documents.models import Chunk
from pgvector.django import CosineDistance
from documents.services.text_embeddings import TextEmbeddings
from .query_parser import QueryParserService
from django.db.models import Q, Max, Min, Count
from django.db.models import Q, Max, Min, Count # Update your imports
import config.settings as Settings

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
        if Settings.DEBUG:
            print(f"\n[DEBUG] Extracted Filters: Courses={filters.specific_courses}, Subjects={filters.general_subjects}, SpecificDates={filters.specific_dates}, StartDate={filters.start_date}, EndDate={filters.end_date}, BroadQuery={filters.is_broad_query}, MetadataIntent={filters.metadata_intent}, TargetPerson={filters.target_person}")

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

        if filters.specific_dates:
            qs = qs.filter(document__meeting_date__in=filters.specific_dates)
        else:
            if filters.start_date:
                qs = qs.filter(document__meeting_date__gte=filters.start_date)
            if filters.end_date:
                qs = qs.filter(document__meeting_date__lte=filters.end_date)

        if filters.target_person:
            qs = qs.filter(
                Q(document__present_members__icontains=filters.target_person) | 
                Q(text__icontains=filters.target_person)
            )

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
            history_text = ""
            for msg in chat_history[-10:]:
                role = "User" if msg['role'] == 'user' else "Assistant"
                history_text += f"{role}: {msg['content']}\n"

            system_content = (
                "Given the conversation history and a follow-up question, "
                "rewrite the follow-up into a standalone search query. "
                "Return only the rewritten query, nothing else. "
                
                "CRITICAL RULES: "
                "1. DATES (EXTREMELY IMPORTANT): If the assistant's previous response contained a specific date (e.g., '2025-11-11'), "
                "and the user refers to it using pronouns (e.g., 'that day', 'then', 'that meeting'), "
                "you MUST physically replace 'that day' with the actual date in your rewritten query. "
                "-> EXAMPLE: If history says 'The latest meeting was 2025-11-11' and user asks 'What courses were discussed on that day?', "
                "you MUST output 'What courses were discussed in the meeting on 2025-11-11?'. "
                "2. PEOPLE & PRONOUNS: If the user refers to a person using pronouns (e.g., 'he', 'she', 'they', 'the professor'), "
                "you MUST replace the pronoun with their actual name from the conversation history. "
                "-> EXAMPLE: 'while he was there' -> 'while Todd Neller was present'. "
                "3. TOPIC SHIFTS: If the user's new question introduces a DIFFERENT or specific course/subject (e.g., 'CS 104'), "
                "this is a topic shift. DO NOT carry over previous courses or subjects from the history. "
                "4. FOLLOW-UPS: ONLY carry over a previous course if the user uses a pronoun (e.g., 'Who taught it?').\n"
                "5. EXACT PRESERVATION: If the user explicitly types a course code (e.g., 'CS 104'), you MUST preserve it exactly as written. "
                "Do NOT truncate, generalize, or remove the numbers (e.g., DO NOT change 'CS 104' to 'CS' or 'Computer Science')."
            )

            user_prompt = (
                f"--- CONVERSATION HISTORY ---\n{history_text}\n"
                f"--- NEW FOLLOW-UP QUESTION ---\nUser: {user_query}\n\n"
                f"Output ONLY the standalone rewritten query:"
            )
            
            env_models = os.environ.get("OPEN_ROUTER_UTILITY_MODELS", "google/gemini-2.5-flash-lite")
            utility_models = [m.strip() for m in env_models.split(",")]
            
            for model_name in utility_models:
                try:
                    response = self.llm_client.chat.completions.create(
                        model=model_name,
                        messages=[
                            {"role": "system", "content": system_content},
                            {"role": "user", "content": user_prompt}
                        ],
                        temperature=0.0,
                        max_tokens=150,
                    )

                    return response.choices[0].message.content.strip()
                except Exception as e:
                    print(f"[WARNING] Contextualizer model {model_name} failed: {e}")
                    continue

            return user_query

        except Exception:
            return user_query

    def generate_answer(self, user_query: str, chat_history: list = None, answer_model: str = None):
        """Retrieves chunks and generates an LLM answer with strict citations.

        chat_history: list of {"role": "user"|"assistant", "content": str} from prior turns.
        """
        start_time = time.time()
        # Contextualize the query if there is prior conversation history
        retrieval_query = self._contextualize_query(user_query, chat_history) if chat_history else user_query

        print(f"\n[DEBUG] Rewritten Query: {retrieval_query}")

        filters = self.query_parser.extract_filters(retrieval_query)

        print(f"\n[DEBUG 2] Metadata Trap Check -> Intent: {filters.metadata_intent} | Person: {filters.target_person} | Broad: {filters.is_broad_query}")

        # Check for Hybrid Metadata Mode
        if filters.metadata_intent:
            metadata_answer = self._handle_metadata_query(filters)
            if metadata_answer:
                return {
                    "answer": metadata_answer,
                    "sources": [],
                    "model_name": "",
                    "usage": {
                        "prompt_tokens": 0,
                        "completion_tokens": 0,
                        "total_tokens": 0,
                    },
                }
            
        # Retrieve the top chunks using the contextualized query
        chunks = self.retrieve_relevant_chunks(retrieval_query)

        print(f"\n[DEBUG] LLM was given {len(chunks)} chunks to read.")

        if not chunks:
            return {
                "answer": "I couldn't find any information regarding that in the committee minutes.",
                "sources": [],
                "model_name": "",
                "usage": {
                    "prompt_tokens": 0,
                    "completion_tokens": 0,
                    "total_tokens": 0,
                },
                "duration_ms": int((time.time() - start_time) * 1000)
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
           - STRICTLY FORBIDDEN: Do NOT use special brackets like 【 or 】.
           - STRICTLY FORBIDDEN: Do NOT include line numbers or dagger symbols (e.g., do NOT use 【3†L9-L13】). 
           - You must ONLY output the standard bracketed integer: [1].
        
        2. TEMPORAL CONTEXT & HISTORICAL TENSE: When encountering relative time phrases (like "next year"), contextualize them using the 'Date' provided for that source. Furthermore, these are historical documents. You MUST use the correct past tense for past events. Do NOT state past proposals as current absolute facts (e.g., do not say "ECON 103 is being eliminated" based on a 2003 document). Instead, explicitly anchor the event in time (e.g., "In December 2003, it was proposed that ECON 103 be eliminated").
        
        3. SYNTHESIS & SUMMARIZATION: If the user asks for a summary, main trends, or overarching decisions, you ARE ALLOWED and ENCOURAGED to synthesize information across multiple sources to identify themes. You do not need to find an exact sentence stating the "trend"; deduce it logically from the provided text.
        
        4. OUT OF DOMAIN QUERIES: If the user's question is completely unrelated to university committees, curriculum, or the provided documents (e.g., "Who are you?", "What AI model are you?", or general knowledge questions), DO NOT explain what is in the documents. Reply EXACTLY and ONLY with: "This chatbot is designed exclusively to answer questions related to the APPC minutes and its contents. I cannot assist with unrelated topics."
        
        5. PARTIAL OR MISSING INFORMATION: If the exact answer to the user's relevant question is not in the provided context, state that clearly (e.g., "The provided documents do not state exactly when X happened..."). However, you SHOULD then summarize any closely related information found in the context that might still be helpful to the user.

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
            env_models = answer_model or os.environ.get("OPEN_ROUTER_SYNTHESIS_MODELS", "google/gemini-2.5-pro")
            synthesis_models = [m.strip() for m in env_models.split(",")]
            
            response = None
            selected_model = ""
            
            for model_name in synthesis_models:
                try:
                    selected_model = model_name
                    response = self.llm_client.chat.completions.create(
                        model=selected_model,
                        messages=messages,
                        temperature=0.3
                    )
                    break
                except Exception as e:
                    print(f"[WARNING] Synthesis model {model_name} failed: {e}")
                    continue
            
            if not response:
                raise Exception("All fallback synthesis models failed.")

            print(f"\n[DEBUG] LLM Response: {response}")
            answer = response.choices[0].message.content

            answer = re.sub(r'【(\d+)[^】]*】', r'[\1]', answer)
            answer = re.sub(r'\[(\d+)†[^\]]*\]', r'[\1]', answer)

            usage = response.usage
            usage_data = {
                "prompt_tokens": getattr(usage, "prompt_tokens", 0) or 0,
                "completion_tokens": getattr(usage, "completion_tokens", 0) or 0,
                "total_tokens": getattr(usage, "total_tokens", 0) or 0,
            }

            bracket_contents = re.findall(r'\[(.*?)\]', answer)
            cited_ids = set()
            for content in bracket_contents:
                nums = re.findall(r'\d+', content)
                cited_ids.update(nums)

            used_sources = [s for s in sources if str(s["id"]) in cited_ids]

            return {
                "answer": answer,
                "sources": used_sources,
                "model_name": getattr(response, "model", selected_model or ""),
                "usage": usage_data,
                "duration_ms": int((time.time() - start_time) * 1000)
            }
        except Exception as e:
            raise Exception(f"LLM Generation failed: {e}")
    

    def generate_title(self, user_query: str) -> str:
        """Generate a short descriptive title from the user's first message."""
        system_content = (
            "You are an expert at creating highly descriptive, punchy titles for chat sessions. "
            "Based on the user's first message, generate a 2-5 word title that captures the core topic. "
            "CRITICAL GUIDELINES:\n"
            "1. Strip out conversational filler (e.g., 'how do I', 'help me with', 'what is', 'can you').\n"
            "2. Focus on the main entities, subjects, or actions.\n"
            "3. Use Title Case (e.g., 'Docker Migration Fix', 'APPC Metadata Retrieval').\n"
            "4. Return ONLY the title text. Do not include quotes, periods, or preamble.\n"
            "5. If the input is gibberish, a single word greeting (e.g., 'hi'), or too vague, reply exactly with: FALLBACK"
        )
        
        env_models = os.environ.get("OPEN_ROUTER_UTILITY_MODELS", "google/gemini-2.5-flash-lite")
        utility_models = [m.strip() for m in env_models.split(",")]
        
        for model_name in utility_models:
            try:
                response = self.llm_client.chat.completions.create(
                    model=model_name,
                    messages=[
                        {"role": "system", "content": system_content},
                        {"role": "user", "content": user_query}
                    ],
                    temperature=0.2,
                    max_tokens=30,
                )
                content = response.choices[0].message.content
                if content:
                    title = content.strip()
                    if title and title != "FALLBACK" and len(title) >= 3:
                        return title

                continue
            except Exception as e:
                print(f"[WARNING] Title model {model_name} failed: {e}")
                continue
        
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

    # def _normalize_answer_markdown(self, text: str) -> str:
    #     """
    #     Normalize model markdown before sending to frontend:
    #     - drop top-level '## Answer' heading
    #     - keep other headings (e.g. Key Details, Timeline)
    #     - ensure each bullet is on its own line with blank spacing
    #     """
    #     if not text:
    #         return text

    #     normalized = text.replace("\\n", "\n").replace("\r\n", "\n").strip()
    #     lines = normalized.split("\n")

    #     output_lines = []
    #     for raw_line in lines:
    #         line = raw_line.strip()
    #         if not line:
    #             continue

    #         # Remove only the Answer heading; preserve other section headings.
    #         if re.match(r"^#{1,6}\s*answer\s*$", line, flags=re.IGNORECASE):
    #             continue

    #         # Split accidental inline bullets after headings/content.
    #         if line.startswith("## "):
    #             output_lines.append(line)
    #             continue

    #         # Convert inline bullet runs into separate lines.
    #         line = re.sub(r"\s+(?=-\s+)", "\n", line)
    #         parts = [p.strip() for p in line.split("\n") if p.strip()]
    #         output_lines.extend(parts)

    #     # Rebuild with readable spacing:
    #     # - blank line before each heading
    #     # - blank line between bullets
    #     rebuilt = []
    #     for i, line in enumerate(output_lines):
    #         is_heading = line.startswith("#")
    #         is_bullet = line.startswith("- ")

    #         if i > 0:
    #             prev = output_lines[i - 1]
    #             prev_is_heading = prev.startswith("#")
    #             prev_is_bullet = prev.startswith("- ")

    #             if is_heading:
    #                 rebuilt.append("")
    #             elif is_bullet and prev_is_bullet:
    #                 rebuilt.append("")
    #             elif is_bullet and prev_is_heading:
    #                 # keep heading directly above first bullet
    #                 pass

    #         rebuilt.append(line)

    #     final_text = "\n".join(rebuilt)
    #     final_text = re.sub(r"\n{3,}", "\n\n", final_text).strip()
    #     return final_text

    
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
            docs = Document.objects.filter(
                Q(present_members__icontains=filters.target_person) | 
                Q(chunks__text__icontains=filters.target_person)
            ).distinct().order_by('-meeting_date')
            
            if docs.exists():
                dates = [str(d.meeting_date) for d in docs[:5]]
                return f"{filters.target_person} was present at or mentioned in {docs.count()} meetings, including: {', '.join(dates)}."
            return f"I could not find any records of {filters.target_person} attending or being mentioned in the meetings in the database."

        return None