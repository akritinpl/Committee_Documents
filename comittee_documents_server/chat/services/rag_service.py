from documents.models import Chunk
from pgvector.django import CosineDistance
from documents.services.text_embeddings import TextEmbeddings
from .query_parser import QueryParserService

class RAGService:
    def __init__(self):
        self.query_parser = QueryParserService()
        self.embedding_service = TextEmbeddings()

    def retrieve_relevant_chunks(self, user_query: str, top_k: int = 5):
        # "Self-Querying"
        filters = self.query_parser.extract_filters(user_query)
        print(f"\n[DEBUG] Extracted Filters: Subject={filters.subject}, Number={filters.course_number}, StartYear={filters.start_year}, EndYear={filters.end_year}")

        # Embed Query
        embed_response = self.embedding_service.chunk_embeddings_query([user_query])
        if not embed_response["success"]:
            raise Exception("Failed to generate embedding for query.")
        query_vector = embed_response["data"][0]

        # Start with all chunks
        qs = Chunk.objects.all().select_related('document').prefetch_related('mentioned_courses')

        # Apply Database Filters
        if filters.subject:
            qs = qs.filter(mentioned_courses__subject=filters.subject)
        if filters.course_number:
            qs = qs.filter(mentioned_courses__number=filters.course_number)
        if filters.start_year:
            qs = qs.filter(document__meeting_date__year__gte=filters.start_year)
        if filters.end_year:
            qs = qs.filter(document__meeting_date__year__lte=filters.end_year)

        # Vector Search
        results = qs.alias(
            distance=CosineDistance('embedding', query_vector)
        ).order_by('distance')[:top_k]

        return results