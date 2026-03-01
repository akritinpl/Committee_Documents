from django.test import TestCase,Client
from django.urls import reverse
from django.contrib.auth import get_user_model
from unittest.mock import patch,MagicMock
from usermanagement.models import EmailVerification,CustomUser

class SignUpTestCase(TestCase):

    def setUp(self):
        self.client = Client()
        self.signup_url = reverse('signup')
        # self.user_model = get_user_model()
        # self.User = self.user_model.objects.create_user(email="test@gettysburg.edu", password="foo")    

        
    
    def test_no_credentials(self):
        """Test that signup fails if required fields are missing."""
        response = self.client.post(self.signup_url, {})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {'error': 'email, password, first_name, and last_name are required'})

    
    def test_invalid_email_format(self):
        """Test that signup fails if email format is invalid."""
        response = self.client.post(self.signup_url, {
            'email': 'test@gmail.com',
            'first_name': 'Test',
            'last_name': 'User',
            'password': 'testpassword123'
        })
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {'error': 'Invalid email format. Must be a gettysburg.edu email.'})


    @patch('usermanagement.views.EmailVerification.objects.get')
    def test_signup_with_unverified_email(self, mock_get):
        """Test that signup fails if email is not verified."""
        mock_get.side_effect = EmailVerification.DoesNotExist
        response = self.client.post(self.signup_url, {
            'email': 'test@gettysburg.edu',
            'first_name': 'Test',
            'last_name': 'User',
            'password': 'testpassword123'
        })

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json(), {'error': 'Email not verified. Please verify your email first.'})
    

    @patch('usermanagement.views.CustomUser.objects')
    @patch('usermanagement.views.EmailVerification.objects')
    def test_signup_with_already_registered_email(self, mock_user, mock_verification):
        """Test that signup fails if email is already registered."""
        
        mock_verification.return_value.verified = True
        mock_user.filter.return_value.exists.return_value = True

        response = self.client.post(self.signup_url, {
            'email': 'test@gettysburg.edu',
            'first_name': 'Test',
            'last_name': 'User',
            'password': 'testpassword123'
        })
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {'error': 'Email already exists'})

    
    @patch('usermanagement.views.CustomUser.objects')
    @patch('usermanagement.views.EmailVerification.objects')
    def test_successful_signup(self, mock_verification_objects, mock_user_objects):
        mock_verification = MagicMock()
        mock_verification.verified = True
        mock_verification.delete.return_value = None
        mock_verification_objects.get.return_value = mock_verification

        mock_user_objects.filter.return_value.exists.return_value = False
        mock_user_objects.create_user.return_value = MagicMock(id=1, email='test@gettysburg.edu')


        data = {
            'email': 'test@gettysburg.edu',
            'first_name': 'Test',
            'last_name': 'User',
            'password': 'testpassword123'
        }

        response = self.client.post(self.signup_url, data, content_type='application/json')

        # Assertions
        self.assertEqual(response.status_code, 201)
        self.assertIn('User created successfully', response.json()['message'])
        mock_user_objects.create_user.assert_called_once_with(
            email='test@gettysburg.edu',
            first_name='Test',
            last_name='User',
            password='testpassword123'
        )
        mock_verification.delete.assert_called_once()
    