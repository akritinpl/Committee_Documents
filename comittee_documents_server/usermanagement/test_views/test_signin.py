from django.test import Client, TestCase
from django.urls import reverse
from unittest.mock import patch,MagicMock
from usermanagement.models import CustomUser

class SignInTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.signin_url = reverse('login')
    

    def test_signin_with_no_email(self):
        response = self.client.post(self.signin_url, {})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {'error':'Email and password are required'})
    
    def test_signin_with_no_password(self):
        response = self.client.post(self.signin_url, {'email': 'test@gettysburg.edu','password': ''})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {'error':'Email and password are required'})
    
    def test_signin_invalid_email(self):
        response = self.client.post(self.signin_url, {'email':"test1@gmail.com",'password':"12345"})
        self.assertEqual(response.status_code,400)
        self.assertEqual(response.json(),{"error":"Invalid email format. Must be a gettysburg.edu email."})
    
    @patch('usermanagement.views.CustomUser.objects')
    def test_signin_email_donotexist(self,mock_user_objects):
        mock_user_objects.get.side_effect = CustomUser.DoesNotExist
        response = self.client.post(self.signin_url,{'email':"test@gettysburg.edu",'password':"12345"})
        self.assertEqual(response.status_code,401)
        self.assertEqual(response.json(),{"error":"Invalid email or password"})
    

    @patch('usermanagement.views.CustomUser.objects.filter')
    def test_sigin_invalid_password(self,mock_user_objects):
        mock_user = MagicMock()
        mock_user.check_password.return_value = False

        mock_user_objects.return_value.exists.return_value = True
        mock_user_objects.return_value.first.return_value = mock_user

        response = self.client.post(self.signin_url,{"email":"test@gettysburg.edu","password":"123456"})

        self.assertEqual(response.status_code,401)
        self.assertEqual(response.json(),{"error":"Invalid email or password"})
    
    @patch('usermanagement.views.CustomUser.objects.get')
    @patch('usermanagement.views.RefreshToken.for_user')
    def test_sigin_valid_email_password(self,mock_refresh,mock_user_objects):
        mock_user = MagicMock()
        mock_user.check_password.return_value = True
        mock_user.id = 1
        mock_user.email = "test@gettysburg.edu"
        mock_user.first_name = "Test"
        mock_user.last_name = "User"

        mock_user_objects.return_value = mock_user
        mock_token = MagicMock()
        mock_token.access_token = "access123"
        mock_refresh.return_value = mock_token

        response = self.client.post(self.signin_url,{"email":"test@gettysburg.edu","password":"123456"})

        self.assertEqual(response.status_code,200)
        self.assertIn("Login successful",response.json()["message"])

    
