from celery import shared_task
from .models import Document
from .services.ingestion_service import DocumentIngestionService
from urllib.parse import urlparse
from django.conf import settings

import logging
import os

logger = logging.getLogger(__name__)

#helped method for getting file path
def get_file_path_from_url(url):
    parsed = urlparse(url)
    path = parsed.path.lstrip("/")
    if path.startswith(settings.MEDIA_URL.lstrip("/")):
        path = path[len(settings.MEDIA_URL.lstrip("/")):]
    full_path = os.path.join(settings.MEDIA_ROOT, path)
    return full_path

@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def process_uploaded_document_task(self,document_id):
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
        file_path = get_file_path_from_url(doc.file_url)
      
        results = service.process_single_file(file_path, document_instance=doc)

        # Save the results (Chunks, Courses) to PostgreSQL
        if results:
            for chunk_data in results:
                print(chunk_data)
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
        
        doc.status = 'COMPLETED'
        doc.save()
        logger.info(f"Successfully processed Document ID: {document_id}")

    except Exception as e:
        logger.error(f"Failed to process Document ID {document_id}: {e}")
        if 'doc' in locals():
            doc.status = 'FAILED'
            doc.save()

        raise e