from celery import shared_task
from .models import Document, Course, Chunk
from .services.ingestion_service import DocumentIngestionService
from .services.text_embeddings import TextEmbeddings
from urllib.parse import urlparse
from django.conf import settings
from django.db.models import Q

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

    courses_obj_created = []
    
    unique_keys = set()
    unique_courses_map = dict()
    
    if len(all_courses_data)>0:

        for course in all_courses_data:

            course_subject = course["subject"]
            course_number = course["number"]
            course_title = course["title"]

            unique_keys.add((course_subject,course_number))

            temp_course_obj = Course(
                subject = course_subject,
                number = course_number,
                title = course_title
            )

            courses_obj_created.append(temp_course_obj)
     
    try:
        Course.objects.bulk_create(courses_obj_created,batch_size=100,ignore_conflicts=True)
    except Exception as e:
        return {}
    
    pairwise_query = Q()
    for unique_subject, unique_number in unique_keys:
        pairwise_query |= Q(subject = unique_subject,number = unique_number)

    courses_objects = Course.objects.filter(pairwise_query)

    for course_obj in courses_objects:
        key = (course_obj.subject,course_obj.number)
        unique_courses_map[key] = course_obj

        
    return unique_courses_map

def _get_current_chunk_courses(courses,courses_objects):
    unique_courses = []
    if len(courses)<=0:
        return unique_courses

    for course in courses:
        course_key = (course["subject"],course["number"])
        if course_key in courses_objects:
            course_object = courses_objects[course_key]
            unique_courses.append(course_object)

    return unique_courses



def _chunk_obj_creation(chunks_data,courses_objects,doc_obj):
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
        current_courses = _get_current_chunk_courses(chunk["courses"],courses_objects)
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
        logger.info("Saved chunk in the database")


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

            all_raw_courses = []
            for chunk_data in results:
                temp_courses = chunk_data["courses"]
                all_raw_courses.extend(temp_courses)
            

            courses = _course_obj_creation(all_raw_courses)
            _chunk_obj_creation(chunks_data=results,courses_objects=courses,doc_obj=doc)
        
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