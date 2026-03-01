from django.test import TestCase,Client
from django.urls import reverse
from django.contrib.auth import get_user_model
from unittest.mock import patch

class RequestOTPTestCase(TestCase):
    def setUp(self):
        self.url = reverse('request_otp')
        self.client = Client()
        self.User = get_user_model()
        self.user = self.User.objects.create_user(email="test@gettysburg.edu", password="foo")
        self.OTP_NUMBER = "12345"
    
    def test_request_otp_invalid_email(self):
        response = self.client.post(self.url, {'email': 'test@gmail.com'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Invalid email format. Must be a gettysburg.edu email.')
    
    def test_request_otp_empty_email(self):
        response = self.client.post(self.url, {'email': ''})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Email is required')
    
    def test_request_otp_user_already_exists(self):
        response = self.client.post(self.url,{'email':"test@gettysburg.edu"})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Email already registered')
    
    @patch('usermanagement.views.EmailMessage.send')
    def test_request_otp_success(self,mock_send):
        mock_send.return_value = True

        data = {'email': 'student@gettysburg.edu'}
        response = self.client.post(self.url, data, content_type='application/json')

        self.assertEqual(response.status_code, 200)
        self.assertIn('OTP sent to your email', response.json()['message'])
        mock_send.assert_called_once()
    
    @patch('usermanagement.views.EmailMessage.send')
    def test_request_otp_email_send_failure(self,mock_send):
        mock_send.side_effect = Exception("SMTP error")
        data = {'email': 'student@gettysburg.edu'}
        response = self.client.post(self.url, data, content_type='application/json')
        self.assertEqual(response.status_code, 500)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['error'], 'Failed to send OTP: SMTP error')
        


        

    
