"""Tests for the auth API endpoints."""
import json
import pytest
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APIClient


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def test_user():
    user = User.objects.create_user(
        username='testuser',
        email='test@example.com',
        password='testpass123',
    )
    return user


@pytest.mark.django_db
class TestAuthAPI:
    """Test authentication endpoints."""

    def test_register_user(self, api_client):
        """Register a new user should return 201 with tokens."""
        response = api_client.post('/api/auth/register/', {
            'username': 'newuser',
            'email': 'new@example.com',
            'password': 'newpass123',
        }, format='json')

        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data['user']['username'] == 'newuser'
        assert 'access' in data['tokens']
        assert 'refresh' in data['tokens']

    def test_register_duplicate_user(self, api_client, test_user):
        """Registering with a duplicate username should fail."""
        response = api_client.post('/api/auth/register/', {
            'username': 'testuser',
            'email': 'another@example.com',
            'password': 'another123',
        }, format='json')

        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_login_success(self, api_client, test_user):
        """Login with correct credentials should return 200 with tokens."""
        response = api_client.post('/api/auth/login/', {
            'username': 'testuser',
            'password': 'testpass123',
        }, format='json')

        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data['user']['username'] == 'testuser'
        assert 'access' in data['tokens']

    def test_login_invalid_password(self, api_client, test_user):
        """Login with wrong password should return 401."""
        response = api_client.post('/api/auth/login/', {
            'username': 'testuser',
            'password': 'wrongpassword',
        }, format='json')

        assert response.status_code == status.HTTP_401_UNAUTHORIZED

    def test_profile_authenticated(self, api_client, test_user):
        """Authenticated user can get their profile."""
        response = api_client.post('/api/auth/login/', {
            'username': 'testuser',
            'password': 'testpass123',
        }, format='json')
        token = response.json()['tokens']['access']

        api_client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        response = api_client.get('/api/auth/profile/')

        assert response.status_code == status.HTTP_200_OK
        assert response.json()['username'] == 'testuser'

    def test_profile_unauthenticated(self, api_client):
        """Unauthenticated request to profile should return 401."""
        response = api_client.get('/api/auth/profile/')
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

    def test_health_check(self, api_client):
        """Health check endpoint should return 200."""
        response = api_client.get('/api/health/')
        assert response.status_code == status.HTTP_200_OK
        assert response.json()['status'] == 'ok'
