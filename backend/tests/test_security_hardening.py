"""P1/P2 hardening from the end-to-end security pass (issues #36-#40).

Runs the isolated gateway and services; the removed AI assistant has no route.
"""
import json
import os
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from uuid import uuid4

import pytest

from backend.tests.test_core_integration import approve_organizer, core  # noqa: F401  (fixture)

def account(client, label):
    email, password = f"{label}-{uuid4().hex[:8]}@example.org", secrets.token_urlsafe(20)
    assert client.post("/auth/register", json={"email": email, "password": password, "full_name": label}).status_code == 201
    token = client.post("/auth/login", json={"email": email, "password": password}).json()["access_token"]
    headers = {"Authorization": "Bearer " + token}
    return client.get("/auth/me", headers=headers).json()["id"], headers, email, password


PROFILE = {"full_name": "Org Person", "company_name": "Honest Events BV", "company_address": "QA",
           "company_email": "co@example.org", "contact_email": "co@example.org", "country": "Belgium",
           "registration_number": "BE-1", "bank_name": "TEST", "bank_account_number": "TEST"}


def published_event(client, organizer, headers, title="Assistant QA event"):
    event = {"organizer_id": organizer, "title": title, "description": "Isolated QA fixture",
             "start_date": "2031-03-01T12:00:00", "end_date": "2031-03-01T14:00:00",
             "capacity": 50, "price": 0, "currency": "EUR", "status": "published"}
    response = client.post("/event", json=event, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_approved_name_cannot_be_swapped_after_review(core):
    client, _ = core
    organizer, headers, *_ = account(client, "rebrand")
    assert client.post(f"/user/{organizer}/organizer", headers=headers, json=PROFILE).status_code == 201
    approve_organizer(client, organizer)
    published_event(client, organizer, headers, "Rebrand QA event")
    public = f"/user/{organizer}/organizer/public"
    assert client.get(public).json()["name"] == "Honest Events BV"
    # The attack: once approved, rename the company to someone else's brand.
    renamed = client.post(f"/user/{organizer}/organizer", headers=headers, json={**PROFILE, "company_name": "Ticketmaster"})
    assert renamed.status_code == 201 and renamed.json()["verification_status"] == "pending"
    assert client.get(public).json() == {"user_id": organizer, "name": "Honest Events BV", "verification_status": "pending"}
    # ...and the re-submission is back in review, so nothing new goes public meanwhile.
    event = {"organizer_id": organizer, "title": "After rename", "start_date": "2031-03-02T12:00:00",
             "end_date": "2031-03-02T14:00:00", "capacity": 5, "price": 0, "currency": "EUR", "status": "published"}
    assert client.post("/event", json=event, headers=headers).status_code == 403
    approve_organizer(client, organizer)
    assert client.get(public).json()["name"] == "Ticketmaster"


def test_login_does_not_reveal_which_emails_exist(core):
    client, _ = core
    _, _, email, _ = account(client, "enum")
    unknown = client.post("/auth/login", json={"email": f"nobody-{uuid4().hex[:6]}@example.org", "password": "whatever-123"})
    wrong = client.post("/auth/login", json={"email": email, "password": "whatever-123"})
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json() == wrong.json() == {"detail": "Incorrect email or password"}


def test_api_docs_are_not_published(core):
    client, _ = core
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404, path


def test_ai_assistant_is_not_available(core):
    client, _ = core
    user, headers, *_ = account(client, "no-ai")
    response = client.post(f"/event/{uuid4()}/chat", headers=headers,
                           json={"user_id": user, "message": "Hello"})
    assert response.status_code == 404
