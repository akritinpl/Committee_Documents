import os
import uuid
from django.conf import settings
from django.core.files.storage import default_storage
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import DemoDoc
from usermanagement.models import CustomUser
from urllib.parse import urlparse
from datetime import datetime
from .DemoDocSerializer import DemoDocSerializer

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

        text_extraction_prompt = f"""
                    You are extracting metadata from meeting minutes.

                    Extract:
                    - title (include the date in the title if it is part of the document title)
                    - meeting_date

                    Rules:
                    - Return ONLY valid JSON.
                    - Do not include markdown or explanations.
                    - meeting_date MUST be formatted exactly like: "February 9, 2005".
                    - Use the full English month name.
                    - Do NOT abbreviate the month.
                    - Format must be: Month Day, Year.
                    - If the date appears in the title, include it as part of the title AND as meeting_date.

                    Examples of valid dates:
                    "February 9, 2005"
                    "April 2, 2008"
                    "October 15, 2012"

                    Examples of INVALID formats:
                    "2005-02-09"
                    "Feb 9, 2005"
                    "9 February 2005"
                    "02/09/2005"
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
            "model":"google/gemma-3-27b-it",
            "messages":messages,
        }

        response = requests.post(
            OPEN_ROUTER_URL,headers=HEADERS,json=payload
        )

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
        print(user)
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
        cleaned_json_obj = document_metadata_json.replace("```json", "").replace("```", "").strip()
        document_obj = json.loads(cleaned_json_obj)
        
        document_title = document_obj['title']
        meeting_date_str = document_obj["meeting_date"]

        temp_meetting_date = datetime.strptime(meeting_date_str,"%B %d, %Y").date()

        print(f"{document_title} and {temp_meetting_date}")


        ext = os.path.splitext(f.name)[1] or ".pdf"
        safe_name = f"{uuid.uuid4().hex}{ext}"
        relative_path = os.path.join(UPLOAD_SUBDIR, safe_name)
        path = default_storage.save(relative_path, f)
        url = request.build_absolute_uri(settings.MEDIA_URL + path)

        

        doc_obj = DemoDoc.objects.create(
            doc_url = url,
            doc_name =document_title,
            upload_by = user,
            meeting_date = temp_meetting_date
        )

        doc_obj.save()


        saved.append({"name": f.name, "url": url, "path": path})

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
    documents = current_user.DemoDocs.order_by("-created_at")[:5]
    documents_serializer = DemoDocSerializer(documents,many=True)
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

    document = DemoDoc.objects.filter(doc_id=document_id).first()
    if not document:
        return Response(
            {"error": "Document not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    document_url = document.doc_url
    file_path = get_file_path_from_url(document_url)
    
    if os.path.exists(file_path):
        os.remove(file_path)

    document.delete()

    return Response(
        {"message": "Deleted successfully"},
        status=status.HTTP_200_OK
    )
    