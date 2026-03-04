import random
import string
from datetime import timedelta
from django.shortcuts import render
from django.utils import timezone
from django.core.mail import EmailMessage, send_mail
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .models import CustomUser, EmailVerification

#The length of the OTP Code
LENGTH_OTP  = 6

#Helper function to generate OTP
def generate_otp():
    """Generate a 6-digit OTP."""
    return ''.join(random.choices(string.digits, k=LENGTH_OTP))

def is_valid_email(email):
    email_array = email.split("@")
    if len(email_array) != 2:
        return False
    elif email_array[1].lower() != "gettysburg.edu":
        return False
    return True


@api_view(['POST'])
def request_otp(request):
    """Step 1: User requests OTP for email verification."""
    email = request.data.get('email')

    if not email:
        return Response(
            {'error': 'Email is required'},
            status=status.HTTP_400_BAD_REQUEST
        )

     #Server-side validation for email format and domain
    is_valid = is_valid_email(email)
    if not is_valid:
        return Response(
            {'error': 'Invalid email format. Must be a gettysburg.edu email.'},
            status=status.HTTP_400_BAD_REQUEST
        )
        
    if CustomUser.objects.filter(email=email).exists():
        return Response(
            {'error': 'Email already registered'},
            status=status.HTTP_400_BAD_REQUEST
        )
     
    otp = generate_otp()
    expires_at = timezone.now() + timedelta(minutes=5)
    

    verification, created = EmailVerification.objects.update_or_create(
        email=email,
        defaults={
            'otp_code': otp,
            'verified': False,
            'attempts': 0,
            'expires_at': expires_at,
        }
    )
    
    try:
        email_message = EmailMessage(
            'Email Verification OTP',
            f'Your OTP is: {otp}. Valid for 5 minutes.',
            'noreply@comitteedocs.com',
            [email],
            )
        email_message.encoding = 'utf-8'
        email_message.send()
    except Exception as e:
        return Response(
            {'error': f'Failed to send OTP: {str(e)}'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )
    
    return Response(
        {'message': 'OTP sent to your email', 'email': email},
        status=status.HTTP_200_OK
    )


@api_view(['POST'])
def verify_otp(request):
    """Step 2: User verifies the OTP sent to their email."""
    email = request.data.get('email')
    otp = request.data.get('otp')
    
    if not email or not otp:
        return Response(
            {'error': 'Email and OTP are required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    #Server-side validation for email format and domain
    is_valid = is_valid_email(email)
    if not is_valid:
        return Response(
            {'error': 'Invalid email format. Must be a gettysburg.edu email.'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    
    if(len(otp) != LENGTH_OTP):
        return Response(
            {'error': f'Invalid OTP format. OTP must be a {LENGTH_OTP}-digit number.'},
            status=status.HTTP_400_BAD_REQUEST
        )
    

    try:
        verification = EmailVerification.objects.get(email=email)
    except EmailVerification.DoesNotExist:
        return Response(
            {'error': 'No verification request found for this email'},
            status=status.HTTP_404_NOT_FOUND
        )
    
    if verification.is_valid_otp(otp):
        verification.verified = True
        verification.save()
        return Response(
            {'message': 'Email verified successfully'},
            status=status.HTTP_200_OK
        )
    
    if verification.is_expired():
        return Response(
            {'error': 'OTP has expired. Request a new one.'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    if verification.attempts >= 5:
        return Response(
            {'error': 'Too many failed attempts. Request a new OTP.'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    return Response(
        {'error': 'Invalid OTP'},
        status=status.HTTP_400_BAD_REQUEST
    )


@api_view(['POST'])
def signup(request):
    """Step 3: User creates account with verified email."""
    email = request.data.get('email')
    password = request.data.get('password')
    first_name = request.data.get('first_name')
    last_name = request.data.get('last_name')

    
    if not all([email, password, first_name, last_name]):
        return Response(
            {'error': 'email, password, first_name, and last_name are required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    

    is_valid = is_valid_email(email)
    if not is_valid:
        return Response(
            {'error': 'Invalid email format. Must be a gettysburg.edu email.'},
            status=status.HTTP_400_BAD_REQUEST
        )


    try:
        verification = EmailVerification.objects.get(email=email, verified=True)
    except EmailVerification.DoesNotExist:
        return Response(
            {'error': 'Email not verified. Please verify your email first.'},
            status=status.HTTP_403_FORBIDDEN
        )
    
   
    if CustomUser.objects.filter(email=email).exists():
        return Response(
            {'error': 'Email already exists'},
            status=status.HTTP_400_BAD_REQUEST
        )
    

    try:
        user = CustomUser.objects.create_user(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name
        )

        verification.delete()
        
        return Response(
            {
                'message': 'User created successfully',
                'user_id': str(user.id),
                'email': user.email
            },
            status=status.HTTP_201_CREATED
        )
    except Exception as e:
        return Response(
            {'error': f'Failed to create user: {str(e)}'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(["POST"])
def login(request):
    email = request.data.get("email")
    password = request.data.get("password")

    if not email or not password:
        return Response(
            {"error": "Email and password are required"},
            status=status.HTTP_400_BAD_REQUEST
        )


    tempEmail = email.strip()
    tempPassword = password.strip()


    try:
        isValid = is_valid_email(tempEmail)
        if not isValid:
            return Response(
                {'error': 'Invalid email format. Must be a gettysburg.edu email.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        user = CustomUser.objects.get(email=tempEmail)
        
        if user.check_password(tempPassword):
            refresh_token = RefreshToken.for_user(user)
            response = Response(
                {
                    "message": "Login successful",
                    "user_id": str(user.id),
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "token":{
                        "access": str(refresh_token.access_token),
                    }
                },
                status=status.HTTP_200_OK
            )
        
            response.set_cookie(
                key = "refresh_token",
                value = str(refresh_token),
                httponly = True,
                secure = False, #TODO: Make it True in the production
                samesite= None,
                path = "api/token/refresh",
            )

            return response
        
    except CustomUser.DoesNotExist:
        return Response(
            {"error": "Invalid email or password"},
            status=status.HTTP_401_UNAUTHORIZED
        )      

    
    
    @api_view(["POST"])
    def logout(request):
        response = Response({"message": "Logged out"})
        response.delete_cookie("refresh_token")
        return response
    

