import os
import re
import numpy as np
from openai import OpenAI
from documents.models import Chunk
from pgvector.django import CosineDistance
from documents.services.text_embeddings import TextEmbeddings
from .query_parser import QueryParserService
from django.db.models import Q

class RAGService:
    def __init__(self):
        self.query_parser = QueryParserService()
        self.embedding_service = TextEmbeddings()
        self.llm_client = OpenAI(
            base_url="https://openrouter.ai/api/v1",
            api_key=os.environ.get("OPENROUTER_API_KEY"),
        )

    def retrieve_relevant_chunks(self, user_query: str, top_k: int = 10):
        # "Self-Querying"
        filters = self.query_parser.extract_filters(user_query)
        print(f"\n[DEBUG] Extracted Filters: Courses={filters.specific_courses}, Subjects={filters.general_subjects}, StartYear={filters.start_year}, EndYear={filters.end_year}")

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

        if filters.start_year:
            qs = qs.filter(document__meeting_date__year__gte=filters.start_year)
        if filters.end_year:
            qs = qs.filter(document__meeting_date__year__lte=filters.end_year)

        qs = qs.distinct()

        # Vector Search
        results = qs.alias(
            distance=CosineDistance('embedding', normalized_query_vector_list)
        ).filter(distance__lte=0.7).order_by('distance')[:top_k]

        return results
    
    def generate_answer(self, user_query: str):
        """Retrieves chunks and generates an LLM answer with strict citations."""
        
        # Retrieve the top chunks
        chunks = self.retrieve_relevant_chunks(user_query, top_k=5)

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
        2. TEMPORAL CONTEXT: When encountering relative time phrases in the text (like "next year", "last month", "currently", or "recently"), you MUST contextualize them using the 'Date' provided for that specific source. For example, if a document from April 2016 mentions "next year", you should phrase your answer as "the following year (2017)" or "the following year (relative to April 2016)".
        
        Do not use external knowledge. If the context does not contain the answer, say "I cannot answer this based on the provided documents. Also, include in which document the question answer was present"

        Context:
        {context_block}

        User Question:
        {user_query}
        """

        # Generate the Response
        try:
            response = self.llm_client.chat.completions.create(
                model="google/gemini-2.5-flash-lite", 
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1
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
    

    def _normalize_embeddings(self,text_embeddings):
        norm = np.linalg.norm(text_embeddings)
        if norm == 0:
            return text_embeddings
        return text_embeddings / norm