from celery import shared_task
from .models import Document, Course, Chunk
from .services.ingestion_service import DocumentIngestionService
from .services.text_embeddings import TextEmbeddings
from urllib.parse import urlparse
from django.conf import settings
from django.db import IntegrityError

import logging
import os


logger = logging.getLogger(__name__)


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
        doc = Document.objects.get(pk=document_id)
        doc.status = 'PROCESSING'
        doc.save()

        service = DocumentIngestionService()
        file_path = get_file_path_from_url(doc.file_url)
        
        # Extraction logic
        results = service.process_single_file(file_path, document_instance=doc)

        # Centralized saving logic
        if results:
            service.save_ingestion_results(doc, results)
            doc.status = 'COMPLETED'
        else:
            doc.status = 'FAILED'
        
        doc.save()

    except Exception as e:
        if 'doc' in locals():
            doc.status = 'FAILED'
            doc.save()
        raise e


