#!/usr/bin/env python
"""Admin registrations for accounts app.
User is already registered by django.contrib.auth, so we just
import to make this module discoverable.  Override UserAdmin
here if custom admin views are needed later.
"""
from django.contrib import admin  # noqa: F401 — keep module discoverable

