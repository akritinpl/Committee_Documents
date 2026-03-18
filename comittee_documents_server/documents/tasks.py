from celery import shared_task
from .models import Document
from .services.ingestion_service import DocumentIngestionService
import logging

logger = logging.getLogger(__name__)

@shared_task
def process_uploaded_document_task(document_id):
    """
    Celery background worker that extracts text and courses from a newly uploaded PDF.
    """
    try:
        # Fetch the document and update status
        doc = Document.objects.get(pk=document_id)
        doc.status = 'PROCESSING'
        doc.save()

        logger.info(f"Starting background processing for Document ID: {document_id}")

        # Initialize the service and process the single file
        service = DocumentIngestionService()
        results = service.process_single_file(doc.file.path, document_instance=doc)

        # Save the results (Chunks, Courses) to PostgreSQL
        if results:
            for chunk_data in results:
                # TODO: Phase 2 - Database Integration & RAG Setup
                # -----------------------------------------------------------
                # 1. Generate Vector Embeddings (For AI Semantic Search):
                #    - Pass `chunk_data['text']` to an embedding model (e.g., OpenAI text-embedding-3-small).
                #    - Retrieve the resulting float array (vector).
                #
                # 2. Save the Text Chunk:
                #    - Create a new `Chunk` database record (requires building the Chunk model in models.py).
                #    - Foreign Key link: `document=doc`
                #    - Store metadata: `chunk_index=chunk_data['chunk_index']`
                #    - Store content: `text=chunk_data['text']`
                #
                # 3. Save the Matched Courses:
                #    - `chunk_data['courses']` is a list of dicts (e.g., [{"subject": "HIST", "number": "105", "status": "EXACT_CODE_MATCH"}]).
                #    - Iterate through the list and create separate `Course` DB records linked to this Chunk.
                #
                # 4. Save the Vector:
                #    - Store the vector array from Step 1 into a pgvector `VectorField` on the Chunk model.
                # -----------------------------------------------------------
                pass

        doc.status = 'COMPLETED'
        doc.save()
        logger.info(f"Successfully processed Document ID: {document_id}")

    except Exception as e:
        logger.error(f"Failed to process Document ID {document_id}: {e}")
        if 'doc' in locals():
            doc.status = 'FAILED'
            doc.save()