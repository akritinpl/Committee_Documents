from celery import shared_task
from .upload_service import MarkdownIngestionService
from documents.models import Document
from urllib.parse import urlparse
from django.conf import settings

import os

def get_file_path_from_url(url):
    parsed = urlparse(url)
    path = parsed.path.lstrip("/")
    if path.startswith(settings.MEDIA_URL.lstrip("/")):
        path = path[len(settings.MEDIA_URL.lstrip("/")):]
    full_path = os.path.join(settings.MEDIA_ROOT, path)
    return full_path


@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def pre_process_uploaded_document(self,document_id,markdown_content=None):
    """
    Celery background worker that extracts text and courses from a newly uploaded PDF using preprocessed markdown content.
    """
    if markdown_content:
        try:
            doc = Document.objects.get(pk=document_id)
            doc.status = 'PROCESSING'
            doc.save()

            service = MarkdownIngestionService()
            file_path = get_file_path_from_url(doc.file_url)
            
            # Process the markdown content directly with file path reference
            results = service.process_markdown_content(file_path, markdown_content, document_instance=doc)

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
