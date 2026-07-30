"""Pytest configuration for Django tests."""
import os
import django
from django.conf import settings


def pytest_configure():
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
    os.environ.setdefault('DJANGO_DEBUG', 'true')
    os.environ.setdefault('DB_ENGINE', 'sqlite')
    django.setup()
