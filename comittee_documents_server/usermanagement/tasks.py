from celery import shared_task
from .models import EmailVerification
import requests
from django.utils import timezone
from datetime import timedelta
from documents.models import Document
from .models import CustomUser
import os
import logging
from uuid import UUID


logger = logging.getLogger(__name__)

class EmailService:

    EMAIL_SERVICE_API_KEY= os.environ.get("EMAIL_SERVICE_API_KEY")

    EMAIL_SERVICE_URL = "https://cs.gettysburg.edu/~bistpr01/Email_Service/"

    HEADERS = {
                "Authorization": f"Bearer {EMAIL_SERVICE_API_KEY}",
                "Content-Type": "application/json",
            }
        
    @classmethod
    @shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
    def invoke_php_otp_service(self,user_email):
        email_response = requests.post(
            EmailService.EMAIL_SERVICE_URL,
            headers=EmailService.HEADERS,
            json={
                "email":user_email,
                "service": "otp"
            }
        )
        
        if email_response.status_code != 201:
            logger.error(f"OTP service failed: status={email_response.status_code} body={email_response.text}")
            raise Exception
        
        email_response_data = email_response.json()

        if not email_response_data["success"]:
            raise Exception
        
        otp = email_response_data["otp"]

        expires_at = timezone.now() + timedelta(minutes=10)

        _, created = EmailVerification.objects.update_or_create(
            email=user_email,
            defaults={
                'otp_code': otp,
                'verified': False,
                'attempts': 0,
                'expires_at': expires_at,
            }
        )

    @classmethod
    @shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
    def invoke_php_upload_success(self, documentId):
        current_document_uuid = UUID(documentId)
        current_document = Document.objects.filter(document_id=current_document_uuid).first()
        uploader_user = current_document.uploaded_by
        document_url = current_document.file_url
        document_name = current_document.filename
        user_first_name = uploader_user.first_name
        user_email = uploader_user.email

        email_response = requests.post(

            EmailService.EMAIL_SERVICE_URL,
            headers= EmailService.HEADERS,

            json={
                "email":user_email,
                "service":"uploadsuccess",
                "firstname":user_first_name,
                "doc_url": document_url,
                "doc_name": document_name
            }
            
        )

        email_data = email_response.json()

        if email_response.status_code !=201:
            logging_message = "Unable to send a success message"+ email_data["message"]
            logger.info(logging_message)
            return
        
        logger.info("Email Sent Successfully!")

        



    @classmethod
    @shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
    def invoke_php_upload_failure(self, documentId):
        current_document = Document.objects.filter(document_id=documentId).first()
        uploader_user = current_document.uploaded_by
        document_url = current_document.file_url

        user_first_name = uploader_user.first_name
        user_email = uploader_user.email

        email_response = requests.post(

            EmailService.EMAIL_SERVICE_URL,
            headers= EmailService.HEADERS,

            json={
                "email":user_email,
                "service":"uploadsuccess",
                "firstname":user_first_name,
                "doc_url": document_url
            }
            
        )

        email_data = email_response.json()

        if email_response.status_code !=201:
            logging_message = "Unable to send a success message"+ email_data["message"]
            logger.info(logging_message)
            return
        
        logger.infor("Upload Failure Email Sent Successfully!")

    
    @classmethod
    @shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
    def invoke_php_password_reset(self,email,firstName,resetLink):
        if not email or not resetLink:
            logger.error("Email and reset link not provided")
            return
        
        email_response = requests.post(
            EmailService.EMAIL_SERVICE_URL,
            headers= EmailService.HEADERS,

            json={
                "email":email,
                "service":"passwordreset",
                "firstname": firstName,
                "reset_link":resetLink
            }
        )

        email_data = email_response.json()

        if email_response.status_code != 201:
            logger.error("Unable to send a password reset link to the user",email_data["message"])
            return 
        
        logger.info("Reset Password Email Successfully sent to the user")




    
