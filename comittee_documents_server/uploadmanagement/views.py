import os
import uuid
from django.conf import settings
from django.core.files.storage import default_storage
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from usermanagement.models import CustomUser
from urllib.parse import urlparse
from datetime import datetime
from .DocumentSerializer import DocumentSerializer
from documents.tasks import process_uploaded_document_task
from documents.models import *
from django.views.decorators.csrf import csrf_exempt
from .tasks import pre_process_uploaded_document
import requests
import base64
import json



PDF_CONTENT_TYPE = "application/pdf"
UPLOAD_SUBDIR = "pdfs"
OPEN_ROUTER_URL = os.environ.get("OPEN_ROUTER_URL")
OPEN_ROUTER_API_KEY = os.environ.get("OPEN_ROUTER_API")

def encode_pdf_to_base64(file):
    return base64.b64encode(file.read()).decode('utf-8')



def openrouter_metdata_extraction(file):
    try:
        
        HEADERS = {
            "Authorization": f"Bearer {OPEN_ROUTER_API_KEY}",
            "Content-Type":"application/json"
            }
        
        encoded_bas64_content = encode_pdf_to_base64(file)

        temp_pdf_url = f"data:application/pdf;base64,{encoded_bas64_content}"

        #We can add this later to a txt file and store the prompt
        text_extraction_prompt = f"""
                                You are extracting metadata from university committee meeting documents.

                                Extract the following fields:

                                1. title
                                - The exact document heading.
                                - Include a date ONLY if it already appears in the title.
                                - Do NOT modify or append anything to the title.

                                2. meeting_date
                                - The official meeting date.
                                - Must always be returned separately even if it appears in the title.

                                3. members
                                - A list of committee member names.
                                - If the document is an annual report, return the names of all committee members listed for that year.
                                - Extract only the person's name, NOT their title or position.

                                Rules:
                                - Return ONLY valid JSON.
                                - Do NOT include markdown or explanations.
                                - Use this exact JSON schema:

                                {{
                                "title": "string",
                                "meeting_date": "string",
                                "members": ["string"]
                                }}

                                Date formatting rules:
                                - meeting_date MUST be formatted exactly as: "Month Day, Year".
                                - Use the full English month name.
                                - Do NOT abbreviate the month.

                                Valid examples:
                                "February 9, 2005"
                                "April 2, 2008"
                                "October 15, 2012"

                                Invalid examples:
                                "2005-02-09"
                                "Feb 9, 2005"
                                "9 February 2005"
                                "02/09/2005"

                                Additional rules:
                                - If the title already contains a date (e.g., "APPC Minutes - April 2, 2008"), keep the title unchanged.
                                - Still return "April 2, 2008" as the meeting_date.
                                - For member entries such as:
                                "Sean Baker (Assistant Registrar)"
                                return only:
                                "Sean Baker"
                """

        messages =[
            {
                "role":"user",
                "content":[
                    {
                        "type":"text",
                        "text":text_extraction_prompt
                    },
                    {
                        "type":"file",
                        "file":{
                            "filename":"document.pdf",
                            "file_data":temp_pdf_url
                        }
                    }
                ]
            }
        ]

        payload = {
            "model":"google/gemini-2.5-flash-lite-preview-09-2025",
            "messages":messages,
        }

        response = requests.post(
            OPEN_ROUTER_URL,headers=HEADERS,json=payload
        )

        if response.status_code != 200:
            return f"API Error: {response.status_code} - {response.text}"

        return response.json()["choices"][0]["message"]["content"]

    except Exception as e:
        return f"{e}"


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def upload(request):

    files = request.FILES.getlist("files") or request.FILES.getlist("file")
    if not files:
        return Response(
            {"error": "No files provided. Use form key 'files' or 'file'."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    current_user_email = request.POST.get('email')

    if not current_user_email:
        return Response(
            {"error": "You are not authorized to access the upload file."},
            status= status.HTTP_401_UNAUTHORIZED
        )
    

    user = CustomUser.objects.filter(email=current_user_email).first()

    if not user or not user.is_staff:
        return Response({
            "error":"You don't have permission."
        },
        status = status.HTTP_401_UNAUTHORIZED
        )
    


    saved = []
    errors = []

    for f in files:
        if f.content_type != PDF_CONTENT_TYPE:
            errors.append({"name": f.name, "error": "Only PDF files are allowed."})
            continue
        
        document_metadata_json = openrouter_metdata_extraction(f)

        if document_metadata_json.startswith("API Error:") or document_metadata_json.startswith("Exception:"):
            errors.append({"name": f.name, "error": document_metadata_json})
            continue

        try:
            cleaned_json_obj = document_metadata_json.replace("```json", "").replace("```", "").strip()
            document_obj = json.loads(cleaned_json_obj)
        except json.JSONDecodeError:
            errors.append({"name": f.name, "error": f"AI returned invalid JSON: {document_metadata_json}"})
            continue
        
        document_title = document_obj['title']
        meeting_date_str = document_obj["meeting_date"]
        members_present = document_obj['members']
        #ToDo: should we store the data in the members data into another table or in the same document table
        temp_meetting_date = datetime.strptime(meeting_date_str,"%B %d, %Y").date()


        ext = os.path.splitext(f.name)[1] or ".pdf"
        safe_name = f"{uuid.uuid4().hex}{ext}"
        relative_path = os.path.join(UPLOAD_SUBDIR, safe_name)
        path = default_storage.save(relative_path, f)
        url = request.build_absolute_uri(settings.MEDIA_URL + path)

        

        doc_obj = Document.objects.create(
            file_url = url,
            filename =document_title,
            uploaded_by = user,
            meeting_date = temp_meetting_date,
            present_members = members_present
        )

        doc_obj.save()


        saved.append({"name": f.name, "url": url, "path": path})
        document_id = doc_obj.document_id
        process_uploaded_document_task.delay(document_id)

    if not saved and errors:
        return Response(
            {"error": "No valid PDFs uploaded.", "details": errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response(
        {
            "message":f"{document_title} successfully Uploaded!"
        },
        status=status.HTTP_201_CREATED,
    )



@api_view(["POST"])
@permission_classes([IsAuthenticated])
def get_all_docs_by_user(request):
    user_email = request.POST.get('email')
    current_user = CustomUser.objects.filter(email=user_email).first()
    if not current_user.is_staff:
        return Response({
            "error":"Un-authorized access."
        },
        status= status.HTTP_401_UNAUTHORIZED,
        )
    
    documents = Document.objects.filter(uploaded_by= current_user).order_by("-uploaded_at")[:5]
    documents_serializer = DocumentSerializer(documents,many=True)
    return Response({
        "documents":documents_serializer.data,
    },
    status= status.HTTP_200_OK,
    )

def get_file_path_from_url(url):
    parsed = urlparse(url)
    path = parsed.path.lstrip("/")
    if path.startswith(settings.MEDIA_URL.lstrip("/")):
        path = path[len(settings.MEDIA_URL.lstrip("/")):]
    full_path = os.path.join(settings.MEDIA_ROOT, path)
    return full_path


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def delete_document(request):
    document_id = request.data.get("doc_id")

    if not document_id:
        return Response(
            {
                "error":"Document Id Should be Provided"
            },
            status = status.HTTP_401_UNAUTHORIZED
        )

    document = Document.objects.filter(document_id=document_id).first()
    if not document:
        return Response(
            {"error": "Document not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    document_url = document.file_url
    file_path = get_file_path_from_url(document_url)
    
    if os.path.exists(file_path):
        os.remove(file_path)

    document.delete()

    return Response(
        {"message": "Deleted successfully"},
        status=status.HTTP_200_OK
    )

# Note this is a backdoor, should not be made public after uploading all the documents as it might possess threats in prod.
# This shall only be used for processing the PDF files and markdown from local machine
@api_view(['POST'])
@csrf_exempt
def bulk_upload(request):
    pdf_file = request.FILES.get("pdf")
    markdown_file = request.FILES.get("markdown")

    if not pdf_file or not markdown_file:
        return Response(
            {"error": "Both 'pdf' and 'markdown' files are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    
    # Extract metadata from PDF
    document_metadata_json = openrouter_metdata_extraction(pdf_file)

    if document_metadata_json.startswith("API Error:") or document_metadata_json.startswith("Exception:"):
        return Response(
            {"error": f"Metadata extraction failed: {document_metadata_json}"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        cleaned_json_obj = document_metadata_json.replace("```json", "").replace("```", "").strip()
        document_obj = json.loads(cleaned_json_obj)
    except json.JSONDecodeError:
        return Response(
            {"error": f"AI returned invalid JSON: {document_metadata_json}"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    document_title = document_obj['title']
    meeting_date_str = document_obj["meeting_date"]
    members_present = document_obj['members']
    temp_meeting_date = datetime.strptime(meeting_date_str, "%B %d, %Y").date()

    # Save PDF file
    ext = os.path.splitext(pdf_file.name)[1] or ".pdf"
    safe_name = f"{uuid.uuid4().hex}{ext}"
    relative_path = os.path.join(UPLOAD_SUBDIR, safe_name)
    path = default_storage.save(relative_path, pdf_file)
    url = request.build_absolute_uri(settings.MEDIA_URL + path)

    user = CustomUser.objects.filter(email="bistpr01@gettysburg.edu").first()    

    doc_obj = Document.objects.create(
        file_url=url,
        filename=document_title,
        uploaded_by=user,
        meeting_date=temp_meeting_date,
        present_members=members_present
    )

    # Read markdown content
    markdown_content = markdown_file.read().decode('utf-8')
    document_id = doc_obj.document_id
    
    # Trigger background processing
    pre_process_uploaded_document.delay(document_id, markdown_content)

    return Response(
        {
            "message": f"{document_title} successfully uploaded and processing started!"
        },
        status=status.HTTP_201_CREATED,
    )