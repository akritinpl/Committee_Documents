from celery import shared_task
from .models import EmailVerification
import requests
from django.utils import timezone
from datetime import timedelta
import os


@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def invoke_php_otp_service(self,user_email):
    
    EMAIL_SERVICE_API_KEY= os.environ.get("EMAIL_SERVICE_API_KEY")
    email_response = requests.post(
        "https://cs.gettysburg.edu/~bistpr01/Email_Service/",
        headers={
            "Authorization": f"Bearer {EMAIL_SERVICE_API_KEY}",
            "Content-Type": "application/json",
        },
        json={
            "email":user_email,
            "service": "otp"
        }
    )
    
    if email_response.status_code != 201:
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

    
