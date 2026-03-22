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

        # Save the results to PostgreSQL
        if results:
            service.save_ingestion_results(doc, results)
        
        doc.status = 'COMPLETED'
        doc.save()
        logger.info(f"Successfully processed Document ID: {document_id}")

    except Exception as e:
        logger.error(f"Failed to process Document ID {document_id}: {e}")
        if 'doc' in locals():
            doc.status = 'FAILED'
            doc.save()

        raise e