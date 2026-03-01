from django.test import TestCase,Client
from django.urls import reverse
from usermanagement.models import EmailVerification
from django.utils import timezone
from datetime import timedelta

class VerifyOTPTestCase(TestCase):
    def setUp(self):
        self.url = reverse('verify_otp')
        self.client = Client()
        self.emailverification = EmailVerification.objects.create(
            email="test@gettysburg.edu",
            otp_code="123456",
            verified=False,
            expires_at = timezone.now() + timedelta(minutes=5)
        )
    

    

    def test_verify_empty_email_and_otp(self):
        response = self.client.post(self.url, {'email': '', 'otp': ''})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Email and OTP are required')
    
    def test_verify_invalid_email_format(self):
        response = self.client.post(self.url, {'email': 'invalidemail', 'otp': '123456'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Invalid email format. Must be a gettysburg.edu email.')
    
    def test_verify_invalid_otp_format(self):
        response = self.client.post(self.url, {'email': 'test@gettysburg.edu', 'otp': '12345'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Invalid OTP format. OTP must be a 6-digit number.')
    
    def test_verify_no_verification_request(self):
        response = self.client.post(self.url, {'email': 'nonexistent@gettysburg.edu', 'otp': '123456'})
        self.assertEqual(response.status_code, 404)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'No verification request found for this email')
    
    def test_verify_expired_otp(self):
        self.emailverification.expires_at = timezone.now() - timedelta(minutes=1)
        self.emailverification.save()

        response = self.client.post(self.url, {'email': 'test@gettysburg.edu', 'otp': '123456'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'OTP has expired. Request a new one.')
    
    def test_verify_valid_otp(self):
        response = self.client.post(self.url, {'email': 'test@gettysburg.edu', 'otp': '123456'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('message', response.data)
        self.assertEqual(response.data['message'], 'Email verified successfully')
        self.emailverification.refresh_from_db()
        self.assertTrue(self.emailverification.verified)
    
    def test_verify_invalid_otp(self):
        response = self.client.post(self.url, {'email': 'test@gettysburg.edu', 'otp': '123457'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Invalid OTP')
        self.emailverification.refresh_from_db()
        self.assertEqual(self.emailverification.attempts, 1)
        self.assertFalse(self.emailverification.verified)
    
    def test_verify_too_many_attempts(self):
        self.emailverification.attempts = 5
        self.emailverification.save()

        response = self.client.post(self.url, {'email': 'test@gettysburg.edu', 'otp': '123456'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Too many failed attempts. Request a new OTP.')
        self.emailverification.refresh_from_db()
        self.assertEqual(self.emailverification.attempts, 5)
        self.assertFalse(self.emailverification.verified)
        

