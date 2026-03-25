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

def _course_obj_creation(all_courses_data):

    logger.info("Saving Courses in the documents")
    unique_courses_map = list()
    
    if len(all_courses_data)>0:

        for course in all_courses_data:
            course_status = course["status"]

            if course_status in ["EXACT_CODE_MATCH","FUZZY_TITLE_MATCH"]:

                course_subject = course["subject"]
                course_number = course["number"]
                course_title = course["title"]

                try:

                    course_num = int(course_number)
                    course_obj, created = Course.objects.get_or_create(
                        subject=course_subject,
                        number=course_num,
                        defaults={"title": course_title}
                    )
                except IntegrityError:

                    course_obj = Course.objects.get(
                        subject=course_subject,
                        number=course_num
                        )
                    created = False

                except(ValueError,TypeError):
                    continue

                
                unique_courses_map.append(course_obj)

        
    return unique_courses_map


def _chunk_obj_creation(chunks_data,doc_obj):

    textEmbeddings = TextEmbeddings()
    chunks_texts = []

    for chunk in chunks_data:
        chunks_texts.append(chunk["text"])
    
    if len(chunks_texts)>0:
        embeddings_result = textEmbeddings.chunk_embeddings_query(chunks_texts)
    
    logger.info(f"Embeddings result: {embeddings_result["success"]}")

    if not embeddings_result["success"]:
        return
    
    embeddings_data = embeddings_result["data"]

    for chunk in chunks_data:
        current_chunk_courses = chunk["courses"]
        current_courses = _course_obj_creation(current_chunk_courses)
        curr_chunk_index = chunk["chunk_index"]
        curr_chunk_text = chunk["text"]
        current_chunk = Chunk(
            document = doc_obj,
            chunk_index = curr_chunk_index,
            text = curr_chunk_text,
            embedding = embeddings_data[curr_chunk_index-1],
        )

        current_chunk.save()
        current_chunk.mentioned_courses.set(current_courses)


@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def process_uploaded_document_task(self,document_id):
    """
    Celery background worker that extracts text and courses from a newly uploaded PDF.
    """
    try:
        # Fetch the document and update status
        doc = Document.objects.get(pk=document_id)
        Chunk.objects.filter(document=doc).delete()
        doc.status = 'PROCESSING'
        doc.save()

        logger.info(f"Starting background processing for Document ID: {document_id}")

        # Initialize the service and process the single file
        service = DocumentIngestionService()
        file_path = get_file_path_from_url(doc.file_url)
      
        results = service.process_single_file(file_path, document_instance=doc)

        # Save the results (Chunks, Courses) to PostgreSQL
        if results:
            
            _chunk_obj_creation(chunks_data=results,doc_obj=doc)
        
            doc.status = 'COMPLETED'
            doc.save()
            logger.info(f"Successfully processed Document ID: {document_id}")
        
        else:
            doc.status = "FAILED"
            doc.save()
            logger.error(f"Failed to process Document ID {document_id}: {e}")


    except Exception as e:
        logger.error(f"Failed to process Document ID {document_id}: {e}")
        if 'doc' in locals():
            doc.status = 'FAILED'
            doc.save()

        raise e