"""Run the real gateway and four services against isolated persistent SQLite DBs.

No production endpoints, accounts, payment providers, Redis or Kafka are used.
PostgreSQL locking, Docker and browser verification require a separate live run.
"""
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import subprocess
import sys
import time
from uuid import uuid4

import httpx
import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def core(tmp_path_factory):
    state = tmp_path_factory.mktemp("newfind")
    names = ["user", "event", "ticketing", "auth", "gateway"]
    ports = {}
    for name in names:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            ports[name] = sock.getsockname()[1]
    urls = {name: f"http://127.0.0.1:{port}" for name, port in ports.items()}
    env = dict(os.environ, PYTHONPATH=str(ROOT), JWT_SECRET=secrets.token_hex(32),
               NEWFIND_GUIDE_PERMIT_SECRET="test-guide-permit-only-" * 3, API_RATE_LIMIT="10000/minute", INTERNAL_API_KEY=secrets.token_hex(32), KAFKA_ENABLED="false", DEBUG="false",
               USER_SERVICE_URL=urls["user"], AUTH_SERVICE_URL=urls["auth"], EVENT_SERVICE_URL=urls["event"],
               TICKETING_SERVICE_URL=urls["ticketing"], CORS_ALLOWED_ORIGINS="https://newfind.example")
    env = {key: value for key, value in env.items() if key.lower() not in {"all_proxy", "http_proxy", "https_proxy"}}
    for name, prefix in [("auth", "auth"), ("user", "users"), ("event", "events"),
                         ("ticket", "tickets"), ("ticketing", "tickets")]:
        env[f"BACKEND_{name.upper()}_URL"] = urls["ticketing" if name == "ticket" else name] + "/" + prefix
    env['BACKEND_COMMUNITY_URL'] = urls['user'] + '/users/communities'
    processes, logs = {}, {}

    def start(name):
        folder = ROOT / "backend" / ("gateway" if name == "gateway" else f"services/{name}")
        log = open(state / f"{name}.log", "a")
        logs[name] = log
        child_env = dict(env, DATABASE_URL=f"sqlite:///{state / (name + '.db')}")
        processes[name] = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--host",
                                           "127.0.0.1", "--port", str(ports[name])],
                                          cwd=folder, env=child_env, stdout=log, stderr=log)
        for _ in range(100):
            if processes[name].poll() is not None:
                pytest.fail((state / f"{name}.log").read_text())
            try:
                if httpx.get(urls[name], timeout=.3, trust_env=False).status_code == 200:
                    return
            except httpx.HTTPError:
                pass
            time.sleep(.1)
        pytest.fail(f"{name} did not become healthy")

    def restart(name):
        processes[name].terminate()
        processes[name].wait(timeout=10)
        logs[name].close()
        start(name)

    try:
        for name in names:
            start(name)
        with httpx.Client(base_url=urls["gateway"], timeout=10, trust_env=False) as client:
            client.qa_database_root = state
            client.event_internal_url = urls["event"]
            client.user_internal_url = urls["user"]
            client.internal_api_key = env["INTERNAL_API_KEY"]
            client.guide_permit_secret = env["NEWFIND_GUIDE_PERMIT_SECRET"]
            yield client, restart
    finally:
        for process in processes.values():
            process.terminate()
        for process in processes.values():
            process.wait(timeout=10)
        for log in logs.values():
            log.close()


def approve_organizer(client, user_id):
    """Stand-in for the operator review (backend/scripts/review_organizer.py)."""
    response = httpx.put(f"{client.user_internal_url}/users/internal/{user_id}/organizer/verification",
                         json={"verification_status": "verified"},
                         headers={"X-Internal-Key": client.internal_api_key}, trust_env=False)
    assert response.status_code == 200, response.text


def test_core_user_journeys_and_security(core):
    client, restart = core
    def account(label):
        payload = {"email": f"{label}@example.org", "password": secrets.token_urlsafe(20), "full_name": label}
        response = client.post("/auth/register", json=payload)
        assert response.status_code == 201, response.text
        assert client.post("/auth/register", json=payload).status_code == 400
        response = client.post("/auth/login", json=payload)
        assert response.status_code == 200, response.text
        tokens = response.json()
        headers = {"Authorization": "Bearer " + tokens["access_token"]}
        me = client.get("/auth/me", headers=headers)
        assert me.status_code == 200, me.text
        user_id = me.json()["id"]
        profile = client.get(f"/user/{user_id}", headers=headers)
        assert profile.status_code == 200 and profile.json()["full_name"] == label
        assert client.patch(f"/user/{user_id}", headers=headers, json={"bio":"Persistent QA profile"}).status_code == 200
        assert client.get(f"/user/{user_id}", headers=headers).json()["bio"] == "Persistent QA profile"
        assert client.post("/auth/login", json={"email":payload["email"],"password":"wrongpassword"}).status_code == 401
        assert client.get("/auth/me", headers={"Authorization": "Bearer " + tokens["refresh_token"]}).status_code == 401
        return user_id, headers

    organizer, organizer_headers = account("organizer")
    attendee, attendee_headers = account("attendee")
    assert client.get(f"/user/{organizer}", headers=attendee_headers).status_code == 403
    assert client.get(f"/user/{organizer}").status_code == 401
    assert client.post("/auth/social-login", json={"email":"attendee@example.org", "provider":"google", "provider_id":"untrusted", "id_token":"invalid"}).status_code == 503
    assert client.post("/auth/register", json={"email":"admin@example.org", "password":"longpassword", "full_name":"admin", "role":"admin"}).status_code == 403
    # V-1 / issue #36: sign-up can never mint an organiser.
    assert client.post("/auth/register", json={"email":"selfmade@example.org", "password":"longpassword", "full_name":"x", "role":"organizer"}).status_code == 403
    assert client.post("/auth/login", json={"email":"selfmade@example.org", "password":"longpassword"}).status_code == 401
    data = {"full_name":"Test Organizer", "company_name":"QA", "company_address":"QA address",
            "company_email":"qa@example.org", "contact_email":"contact@example.org", "country":"Belgium", "registration_number":"TEST",
            "bank_name":"TEST ONLY", "bank_account_number":"TEST ONLY"}
    r = client.post(f"/user/{organizer}/organizer", headers=organizer_headers, json=data)
    assert r.status_code == 201, r.text
    assert r.json()["contact_email"] == "contact@example.org"
    restart("user")
    assert client.get(f"/user/{organizer}/organizer", headers=organizer_headers).json()["contact_email"] == "contact@example.org"
    public = client.get(f"/user/{organizer}/organizer/public")
    assert public.status_code == 200, public.text
    assert public.json() == {"user_id": organizer, "name": "QA", "verification_status": "pending"}
    assert client.get(f"/user/{organizer}/organizer", headers=attendee_headers).status_code == 403
    assert client.post(f"/user/{organizer}/organizer/public", json={}, headers=attendee_headers).status_code == 403
    event = {"organizer_id":organizer, "title":"Integration QA Event", "description":"Automated isolated test",
             "start_date":"2030-12-01T12:00:00", "end_date":"2030-12-01T14:00:00",
             "capacity":2, "price":0, "currency":"EUR", "status":"published"}
    assert client.post("/event/", json=event).status_code == 401
    assert client.post("/event", json=event).status_code == 401
    # V-1 / issue #36: a pending organiser can prepare drafts but nothing goes public.
    pending = client.post("/event", json=event, headers=organizer_headers)
    assert pending.status_code == 403 and "awaiting verification" in pending.json()["detail"], pending.text
    for status in ("registration_closed", "cancelled", "completed"):
        assert client.post("/event", json={**event, "status": status}, headers=organizer_headers).status_code == 403
    draft = client.post("/event", json={**event, "title": "Pending organiser draft", "status": "draft"}, headers=organizer_headers)
    assert draft.status_code == 201, draft.text
    draft_id = draft.json()["id"]
    assert client.patch(f"/event/{draft_id}", json={"status": "published"}, headers=organizer_headers).status_code == 403
    assert client.patch(f"/event/{draft_id}", json={"title": "Pending organiser draft v2"}, headers=organizer_headers).status_code == 200
    assert client.get("/event/search", params={"q": "Pending organiser"}).json() == []
    review = client.user_internal_url + f"/users/internal/{organizer}/organizer/verification"
    assert httpx.put(review, json={"verification_status": "verified"}, trust_env=False).status_code == 403
    assert client.put(f"/user/internal/{organizer}/organizer/verification", json={"verification_status": "verified"},
                      headers=organizer_headers).status_code == 403
    internal = {"X-Internal-Key": client.internal_api_key}
    assert httpx.get(review, headers=internal, trust_env=False).json()["verification_status"] == "pending"
    queue = httpx.get(client.user_internal_url + "/users/internal/organizers", headers=internal, trust_env=False).json()
    assert [entry["user_id"] for entry in queue] == [organizer]
    approved = httpx.put(review, json={"verification_status": "verified"}, headers=internal, trust_env=False)
    assert approved.status_code == 200 and approved.json()["verification_status"] == "verified", approved.text
    assert client.patch(f"/event/{draft_id}", json={"status": "published"}, headers=organizer_headers).status_code == 200
    assert client.get("/event/search", params={"q": "Pending organiser"}).json()[0]["id"] == draft_id
    r = client.post("/event", json=event, headers=organizer_headers)
    assert r.status_code == 201, r.text
    event_id = r.json()["id"]
    assert client.get("/event/search", params={"q":"Integration QA"}).json()[0]["id"] == event_id
    online = client.post("/event", json={**event, "title": "Online date boundary", "event_type": "Online"},
                         headers=organizer_headers)
    assert online.status_code == 201, online.text
    online_id = online.json()["id"]
    search = {"q": "Online date boundary", "event_type": "Online", "date_from": "2030-12-01",
              "lat": 50.85, "lng": 4.35, "radius": 10}
    results = client.get("/event/search", params={**search, "date_to": "2030-12-01"})
    assert results.status_code == 200 and [row["id"] for row in results.json()] == [online_id]
    assert results.json()[0]["distance_km"] is None
    for spelling in ("online", "ONLINE"):
        same = client.get("/event/search", params={**search, "event_type": spelling, "date_to": "2030-12-01"})
        assert same.status_code == 200 and [row["id"] for row in same.json()] == [online_id]
    assert client.get("/event/search", params={**search, "event_type": "in-person", "date_to": "2030-12-01"}).json() == []
    assert client.get("/event/search", params={**search, "date_to": "2030-12-01T00:00:00Z"}).json() == []
    assert client.get("/event/search", params={**search, "date_to": "2030-12-01T13:00:00+02:00"}).json() == []
    assert client.get("/event/search", params={**search, "date_to": "invalid"}).status_code == 422
    assert client.get(f"/event/{event_id}").status_code == 200
    assert client.patch(f"/event/{event_id}", json={"title":"Hijack"}, headers=attendee_headers).status_code == 403
    assert client.patch(f"/event/{event_id}", json={"title":"Integration QA Updated"}, headers=organizer_headers).status_code == 200
    draft = client.post("/event", json={**event, "title": "Draft lifecycle QA", "status": "draft"}, headers=organizer_headers)
    assert draft.status_code == 201, draft.text
    draft_id = draft.json()["id"]
    params = {"organizer_id": organizer, "status": "draft"}
    assert any(row["id"] == draft_id for row in client.get("/event/search", params=params, headers=organizer_headers).json())
    assert client.get("/event/search", params=params).status_code == 401
    assert client.get("/event/search", params=params, headers=attendee_headers).status_code == 403
    assert client.get(f"/event/{draft_id}").status_code == 401
    assert client.get(f"/event/{draft_id}", headers=organizer_headers).status_code == 200
    assert client.patch(f"/event/{draft_id}", json={"status": "published"}, headers=organizer_headers).status_code == 200
    assert client.get(f"/event/{draft_id}").status_code == 200
    booking = {"event_id":event_id, "user_id":attendee, "quantity":2, "request_id":str(uuid4())}
    r = client.post("/ticket/book", json=booking, headers=attendee_headers)
    assert r.status_code == 201, r.text
    ticket_ids = [t["id"] for t in r.json()]
    assert len(ticket_ids) == 2
    assert client.get(f"/event/{event_id}").json()["tickets_sold"] == 2
    assert next(row for row in client.get("/event/search").json() if row["id"] == event_id)["tickets_sold"] == 2
    assert [t["id"] for t in client.post("/ticket/book", json=booking, headers=attendee_headers).json()] == ticket_ids
    booking["request_id"] = str(uuid4())
    assert client.post("/ticket/book", json=booking, headers=attendee_headers).status_code == 409
    assert client.get(f"/ticket/user/{attendee}", headers=organizer_headers).status_code == 403
    restart("ticketing")
    r = client.get(f"/ticket/user/{attendee}", headers=attendee_headers)
    assert r.status_code == 200 and {t["id"] for t in r.json()} == set(ticket_ids)
    assert all(t["event"]["title"] == "Integration QA Updated" for t in r.json())
    assert client.post("/event/internal/ticket-events", json=[event_id]).status_code == 403
    extra = client.post("/ticket/book", headers=attendee_headers,
                        json={**booking, "event_id": draft_id, "quantity": 1, "request_id": str(uuid4())})
    assert extra.status_code == 201, extra.text
    with sqlite3.connect(client.qa_database_root / 'event.db') as event_db:
        event_db.execute("DELETE FROM events WHERE id = ?", (draft_id.replace('-', ''),))
    r = client.get(f"/ticket/user/{attendee}", headers=attendee_headers)
    assert r.status_code == 200
    summaries = {ticket["id"]: ticket["event"] for ticket in r.json()}
    assert summaries[extra.json()[0]["id"]] is None
    assert all(summaries[ticket_id]["title"] == "Integration QA Updated" for ticket_id in ticket_ids)
    assert client.get("/event/" + str(uuid4())).status_code == 404
    assert client.post("/event/", headers=organizer_headers, content="broken").status_code == 400
    assert client.post("/ticket/book", headers=attendee_headers, json={**booking,"quantity":-1}).status_code == 422
    event.update(title="Paid QA Event", price=10)
    paid_id = client.post("/event/", json=event, headers=organizer_headers).json()["id"]
    assert client.post("/ticket/book", headers=attendee_headers, json={**booking,"event_id":paid_id}).status_code == 503
    assert client.post("/payment/intent", headers=attendee_headers, json={}).status_code == 403
    preflight = client.options("/event/search", headers={"Origin":"https://newfind.example", "Access-Control-Request-Method":"GET"})
    assert preflight.headers["access-control-allow-origin"] == "https://newfind.example"
    denied = client.options("/event/search", headers={"Origin":"https://evil.example", "Access-Control-Request-Method":"GET"})
    assert "access-control-allow-origin" not in denied.headers


def test_external_listings_are_private_to_import_and_cannot_issue_tickets(core):
    client, _ = core
    payload = {"email": "external-check@example.org", "password": secrets.token_urlsafe(20), "full_name": "QA"}
    assert client.post("/auth/register", json=payload).status_code == 201
    token = client.post("/auth/login", json=payload).json()["access_token"]
    headers = {"Authorization": "Bearer " + token}
    user = client.get("/auth/me", headers=headers).json()["id"]
    listing = {"organizer_id": str(uuid4()), "title": "External Provider QA Listing", "start_date": "2031-12-01T12:00:00",
               "end_date": "2031-12-01T14:00:00", "capacity": 100, "price": 0, "status": "published",
               "source": "ticketmaster", "external_id": "QA-LOCAL-ONLY", "event_website": "https://www.ticketmaster.be/event/qa-local-only"}
    endpoint = client.event_internal_url + "/events/ingest"
    assert httpx.post(endpoint, json=listing, trust_env=False).status_code == 403
    internal = {"X-Internal-Key": client.internal_api_key}
    response = httpx.post(endpoint, json=listing, headers=internal, trust_env=False)
    assert response.status_code == 200, response.text
    event_id = response.json()["id"]
    again = httpx.post(endpoint, json={**listing, "title": "External Provider QA Updated"}, headers=internal, trust_env=False)
    assert again.json()["id"] == event_id
    assert client.post("/event/ingest", json=listing, headers=headers).status_code == 403
    bad = httpx.post(endpoint, json={**listing, "event_website": "https://ticketmaster.com.evil.example/fake"}, headers=internal, trust_env=False)
    assert bad.status_code == 422
    booking = {"event_id": event_id, "user_id": user, "quantity": 1, "request_id": str(uuid4())}
    assert client.post("/ticket/book", json=booking, headers=headers).status_code == 409
    assert client.get(f"/ticket/user/{user}", headers=headers).json() == []
    free = client.get("/event/search", params={"price_max": 0}).json()
    assert all(e["id"] != event_id for e in free)


def test_professional_event_operations_and_cross_border_discovery(core):
    client, restart = core
    def new_account(label):
        payload = {'email': f'{label}@example.org', 'password': secrets.token_urlsafe(20), 'full_name': label}
        assert client.post('/auth/register', json=payload).status_code == 201
        token = client.post('/auth/login', json=payload).json()['access_token']
        headers = {'Authorization': 'Bearer ' + token}
        return client.get('/auth/me', headers=headers).json()['id'], headers
    owner, oh = new_account('professional-organizer')
    guest, gh = new_account('professional-attendee')
    stranger, sh = new_account('professional-outsider')
    profile = {'full_name': 'Professional QA', 'company_name': 'SYNTHETIC QA ONLY', 'company_address': 'QA ONLY',
               'company_email': 'qa@example.org', 'contact_email': 'qa@example.org', 'country': 'Belgium',
               'registration_number': 'TEST', 'bank_name': 'TEST', 'bank_account_number': 'TEST'}
    assert client.post(f'/user/{owner}/organizer', headers=oh, json=profile).status_code == 201
    approve_organizer(client, owner)
    base = {'organizer_id': owner, 'title': 'Cross-border operations QA', 'description': 'Isolated professional QA fixture',
            'start_date': '2031-05-01T12:00:00Z', 'end_date': '2031-05-01T15:00:00Z', 'price': 0,
            'currency': 'EUR', 'capacity': 20, 'status': 'published', 'timezone': 'Europe/Brussels',
            'agenda': [{'id': 'one', 'title': 'Welcome', 'time': '14:00'}],
            'faq': [{'id': 'one', 'question': 'Is this a test?', 'answer': 'Yes'}],
            'organization_name': 'SYNTHETIC QA ONLY'}
    events = []
    for name, location in [('Brussels', {'latitude': 50.85, 'longitude': 4.35}),
                           ('Maastricht', {'latitude': 50.85, 'longitude': 5.69}),
                           ('Berlin', {'latitude': 52.52, 'longitude': 13.40}), ('Unknown', {})]:
        response = client.post('/event', headers=oh, json={**base, 'title': base['title'] + ' ' + name, 'location': location})
        assert response.status_code == 201, response.text
        events.append(response.json())
    eid = events[0]['id']
    nearby = client.get('/event/search', params={'q': 'Cross-border operations QA', 'lat': 50.85, 'lng': 4.35, 'radius': 200})
    assert nearby.status_code == 200, nearby.text
    assert {e['id'] for e in nearby.json()} == {events[0]['id'], events[1]['id']}
    assert all(e['distance_km'] <= 200 for e in nearby.json())
    assert client.get('/event/search', params={'lat': 91, 'lng': 4}).status_code == 422
    assert client.get('/event/search', params={'price_max': 100}).status_code == 422
    assert client.get('/event/search', params={'price_max': 100, 'currency': 'EUR'}).status_code == 200
    edited = client.patch(f'/event/{eid}', headers=oh, json={'faq': [{'id': 'two', 'question': 'Saved?', 'answer': 'Yes'}], 'offer_name': 'QA admission'})
    assert edited.status_code == 200, edited.text
    restart('event')
    persisted = client.get(f'/event/{eid}').json()
    assert persisted['agenda'][0]['title'] == 'Welcome' and persisted['faq'][0]['question'] == 'Saved?'
    assert client.patch(f'/event/{eid}', headers=oh, json={'end_date': '2020-01-01T00:00:00'}).status_code == 422
    assert client.patch(f'/event/{eid}', headers=oh, json={'currency': 'USD'}).status_code == 409
    ticket = client.post('/ticket/book', headers=gh, json={'event_id': eid, 'user_id': guest, 'quantity': 1, 'request_id': str(uuid4())})
    assert ticket.status_code == 201, ticket.text
    ticket = ticket.json()[0]
    assert client.get(f'/ticket/organizer/{owner}/attendees', headers=sh).status_code == 403
    people = client.get(f'/ticket/organizer/{owner}/attendees', headers=oh)
    assert people.status_code == 200, people.text
    assert people.json()[0]['email'] == 'professional-attendee@example.org'
    room = client.post(f'/event/{eid}/conversations', headers=gh, json={}).json()['id']
    messages_url = f'/event/conversations/{room}/messages'
    assert client.get(messages_url, headers=sh).status_code == 404
    assert client.post(messages_url, headers=gh, json={'content': 'Participant question', 'request_id': str(uuid4())}).status_code == 201
    assert client.post(messages_url, headers=oh, json={'content': 'Organizer answer', 'request_id': str(uuid4())}).status_code == 201
    restart('event')
    messages = client.get(messages_url, headers=gh)
    assert len(messages.json()) == 2 and messages.json()[1]['is_organizer'] is True
    assert messages.json()[0]['name'] == 'professional-attendee'
    rooms = client.get('/event/rooms', headers=gh)
    assert rooms.status_code == 200 and rooms.json()[0]['unread_count'] == 1
    assert client.post(f'/event/conversations/{room}/read', headers=gh, json={'message_id': messages.json()[-1]['id']}).status_code == 200
    assert client.get('/event/rooms', headers=gh).json()[0]['unread_count'] == 0
    assert client.post(f'/ticket/check-in/{eid}', headers=sh, json={'qr_code_hash': ticket['qr_code_hash']}).status_code == 403
    checked = client.post(f'/ticket/check-in/{eid}', headers=oh, json={'qr_code_hash': ticket['qr_code_hash']})
    assert checked.status_code == 200 and checked.json()['already_checked_in'] is False
    assert client.post(f'/ticket/check-in/{eid}', headers=oh, json={'qr_code_hash': ticket['qr_code_hash']}).json()['already_checked_in'] is True
    restart('ticketing')
    assert client.get(f'/event/{eid}').json()['tickets_sold'] == 1
    assert client.get(f'/ticket/user/{guest}', headers=gh).json()[0]['checked_in_at'] is not None
    closed = client.patch(f'/event/{eid}', headers=oh, json={'status': 'registration_closed'})
    assert closed.status_code == 200, closed.text
    assert any(e['id'] == eid for e in client.get('/event/search').json())
    assert client.post('/ticket/book', headers=gh, json={'event_id': eid, 'user_id': guest, 'quantity': 1, 'request_id': str(uuid4())}).status_code == 409
    moved = client.patch(f'/event/{eid}', headers=oh, json={'start_date': '2031-05-02T12:00:00Z', 'end_date': '2031-05-02T15:00:00Z'})
    assert moved.status_code == 200, moved.text
    notices = client.get('/event/notifications', headers=gh)
    assert notices.status_code == 200, notices.text
    assert notices.json()['unread_count'] == 2
    assert {n['kind'] for n in notices.json()['items']} == {'ticket_issued','rescheduled'}
    notice = next(n['id'] for n in notices.json()['items'] if n['kind']=='rescheduled')
    assert client.post(f'/event/notifications/{notice}/read', headers=sh).status_code == 404
    assert client.post(f'/event/notifications/{notice}/read', headers=gh).status_code == 200
    restart('event')
    assert client.get('/event/notifications', headers=gh).json()['unread_count'] == 1
    assert client.post('/event/notifications/read',headers=gh).status_code==200
    assert client.get('/event/notifications',headers=gh).json()['unread_count']==0
    stats = client.get(f'/ticket/organizer/{owner}/overview', headers=oh)
    assert stats.status_code == 200, stats.text
    assert stats.json()['portfolio']['ticketsSold'] == 1 and stats.json()['portfolio']['checkedIn'] == 1
    assert client.get(f'/ticket/qr/{ticket["id"]}', headers=sh).status_code == 404
    assert client.get(f'/ticket/qr/{ticket["id"]}', headers=gh).status_code == 200


def test_admin_organizer_review_page_api(core):
    """The /admin/organizers page: admin role checked live, never self-granted."""
    client, _ = core
    def account(label):
        email, password = f"{label}-{uuid4().hex[:8]}@example.org", secrets.token_urlsafe(20)
        user_id = client.post("/auth/register", json={"email": email, "password": password, "full_name": label}).json()["user_id"]
        login = lambda: {"Authorization": "Bearer " + client.post("/auth/login", json={"email": email, "password": password}).json()["access_token"]}
        return user_id, email, login
    def set_role(email, role):
        # What backend/scripts/grant_admin.py does inside the auth container.
        with sqlite3.connect(client.qa_database_root / "auth.db") as db:
            db.execute("UPDATE users_credentials SET role=?, token_version=token_version+1 WHERE email=?", (role, email))
    applicant, _, applicant_login = account("applicant")
    ah = applicant_login()
    profile = {"full_name": "Applicant", "company_name": "Applicant Co", "company_address": "QA", "company_email": "co@example.org",
               "contact_email": "co@example.org", "country": "Belgium", "registration_number": "QA",
               "bank_name": "TEST", "bank_account_number": "TEST"}
    assert client.post(f"/user/{applicant}/organizer", headers=ah, json=profile).status_code == 201
    reviewer, reviewer_email, reviewer_login = account("reviewer")
    queue, decide = "/user/admin/organizers", f"/user/admin/organizers/{applicant}"
    assert client.get(queue).status_code == 401
    for headers in (ah, reviewer_login()):
        assert client.get(queue, headers=headers).status_code == 403
        assert client.put(decide, headers=headers, json={"verification_status": "verified", "reason": "Documents checked"}).status_code == 403
    set_role(reviewer_email, "ADMIN")
    rh = reviewer_login()
    pending = client.get(queue, headers=rh)
    assert pending.status_code == 200, pending.text
    entry = next(item for item in pending.json() if item["user_id"] == applicant)
    assert entry["company_name"] == "Applicant Co" and entry["bank_account_number"] == "TEST"
    assert client.put(decide, headers=rh, json={"verification_status": "pending", "reason": "Documents checked"}).status_code == 422
    assert client.put(decide, headers=rh, json={"verification_status": "verified"}).status_code == 422
    assert client.put(decide, headers=rh, json={"verification_status": "verified", "reason": "ok"}).status_code == 422
    approved = client.put(decide, headers=rh, json={"verification_status": "verified", "reason": "Company registration checked"})
    assert approved.status_code == 200 and approved.json()["verification_status"] == "verified", approved.text
    assert all(item["user_id"] != applicant for item in client.get(queue, headers=rh).json())
    assert applicant in [item["user_id"] for item in client.get(queue, headers=rh, params={"status": "verified"}).json()]
    event = {"organizer_id": applicant, "title": "Approved by admin page", "start_date": "2031-01-01T12:00:00",
             "end_date": "2031-01-01T14:00:00", "capacity": 5, "price": 0, "currency": "EUR", "status": "published"}
    assert client.post("/event", json=event, headers=ah).status_code == 201
    assert client.put(decide, headers=rh, json={"verification_status": "unverified", "reason": "Payout details failed review"}).json()["verification_status"] == "unverified"
    trail = client.get("/user/admin/audit", headers=rh, params={"target_id": applicant}).json()
    assert [e["action"] for e in trail] == ["organizer.revoke", "organizer.approve"]
    assert trail[0]["reason"] == "Payout details failed review" and trail[0]["actor_email"] == reviewer_email
    assert client.post("/event", json=event, headers=ah).status_code == 403
    # Revoking admin ends the old session immediately.
    set_role(reviewer_email, "USER")
    assert client.get(queue, headers=rh).status_code == 401
    assert client.get(queue, headers=reviewer_login()).status_code == 403


def test_admin_console_moderation_content_and_audit(core):
    """Every admin change needs a reason, is audited, and is reversible."""
    client, _ = core
    def account(label):
        email, password = f"{label}-{uuid4().hex[:8]}@example.org", secrets.token_urlsafe(20)
        user_id = client.post("/auth/register", json={"email": email, "password": password, "full_name": label}).json()["user_id"]
        login = lambda: {"Authorization": "Bearer " + client.post("/auth/login", json={"email": email, "password": password}).json()["access_token"]}
        return user_id, email, password, login
    def set_role(email, role):
        with sqlite3.connect(client.qa_database_root / "auth.db") as db:
            db.execute("UPDATE users_credentials SET role=?, token_version=token_version+1 WHERE email=?", (role, email))
    organizer, _, _, organizer_login = account("console-organizer")
    oh = organizer_login()
    profile = {"full_name": "Console Org", "company_name": "Console Co", "company_address": "QA", "company_email": "c@example.org",
               "contact_email": "c@example.org", "country": "Belgium", "registration_number": "QA",
               "bank_name": "TEST", "bank_account_number": "TEST"}
    assert client.post(f"/user/{organizer}/organizer", headers=oh, json=profile).status_code == 201
    approve_organizer(client, organizer)
    event = client.post("/event", headers=oh, json={"organizer_id": organizer, "title": "Moderation target event",
                        "start_date": "2031-02-01T12:00:00", "end_date": "2031-02-01T14:00:00", "capacity": 5,
                        "price": 0, "currency": "EUR", "status": "published"})
    assert event.status_code == 201, event.text
    event_id = event.json()["id"]
    member, member_email, member_password, member_login = account("console-member")
    mh = member_login()
    admin_id, admin_email, _, admin_login = account("console-admin")

    # Nobody but an admin reaches any console route, through any service.
    routes = [("get", "/auth/admin/users", None), ("get", "/event/admin/events", None),
              ("get", "/user/admin/audit", None), ("get", "/user/admin/content", None),
              ("post", f"/auth/admin/users/{member}/status", {"action": "suspend", "reason": "Spam reported by users"}),
              ("post", f"/event/admin/events/{event_id}/moderation", {"action": "delete", "reason": "Spam reported by users"}),
              ("put", "/user/admin/content/announcement", {"value": {"enabled": True, "message": "x"}, "reason": "Spam reported by users"})]
    for headers in ({}, mh, oh):
        for method, url, body in routes:
            response = client.request(method, url, headers=headers, json=body)
            assert response.status_code in (401, 403), (url, response.status_code)
    set_role(admin_email, "ADMIN")
    ah = admin_login()

    def book(event):
        r = client.post("/ticket/book", headers=mh, json={"user_id": member, "event_id": event, "quantity": 1, "request_id": str(uuid4())})
        assert r.status_code == 201, r.text
    def notices():
        return client.get("/event/notifications", headers=member_login()).json()["items"]
    def outbox():
        with sqlite3.connect(client.qa_database_root / "event.db") as db:
            return db.execute("SELECT COUNT(*) FROM event_mail_outbox").fetchone()[0]
    book(event_id)
    mails_before = outbox()

    # Events: delete archives (row kept, marked deleted), hides it from everyone
    # including its organiser, cancels it and notifies + emails ticket holders.
    listing = client.get("/event/admin/events", headers=ah, params={"q": "Moderation target"}).json()
    assert listing["total"] == 1 and listing["items"][0]["id"] == event_id
    moderate = f"/event/admin/events/{event_id}/moderation"
    assert client.post(moderate, headers=ah, json={"action": "delete"}).status_code == 422
    assert client.post(moderate, headers=ah, json={"action": "delete", "reason": "short"}).status_code == 422
    deleted = client.post(moderate, headers=ah, json={"action": "delete", "reason": "Misleading listing reported twice"})
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["deleted_reason"] == "Misleading listing reported twice" and deleted.json()["status"] == "cancelled"
    assert client.post(moderate, headers=ah, json={"action": "delete", "reason": "Misleading listing reported twice"}).status_code == 409
    for headers in ({}, mh, oh):
        assert client.get(f"/event/{event_id}", headers=headers).status_code in (401, 404)
    assert client.get(f"/event/{event_id}", headers=oh).status_code == 404
    assert event_id not in [e["id"] for e in client.get("/event/search", params={"q": "Moderation target"}).json()]
    assert event_id not in [e["id"] for e in client.get("/event/search", headers=oh, params={"organizer_id": organizer, "status": "cancelled"}).json()]
    assert client.patch(f"/event/{event_id}", headers=oh, json={"title": "Edited after deletion"}).status_code == 404
    assert client.post("/ticket/book", headers=mh, json={"user_id": member, "event_id": event_id, "quantity": 1, "request_id": str(uuid4())}).status_code == 409
    cancelled = [n for n in notices() if n["title"] == "Moderation target event has been cancelled"]
    assert len(cancelled) == 1 and cancelled[0]["href"] == "/dashboard", notices()
    assert outbox() == mails_before + 1
    archived = client.get("/event/admin/events", headers=ah, params={"state": "deleted", "q": "Moderation target"}).json()
    assert archived["total"] == 1 and archived["items"][0]["deleted_at"]
    assert client.post(moderate, headers=ah, json={"action": "restore", "reason": "Deleted the wrong listing by mistake"}).status_code == 200
    restored = client.get(f"/event/{event_id}", headers=oh)
    assert restored.status_code == 200 and restored.json()["status"] == "cancelled"
    assert outbox() == mails_before + 1

    # Users: suspension ends open sessions and blocks sign-in; admins and self are protected.
    status = f"/auth/admin/users/{member}/status"
    found = client.get("/auth/admin/users", headers=ah, params={"q": member_email}).json()
    assert found["total"] == 1 and found["items"][0]["state"] == "active"
    assert client.post(status, headers=ah, json={"action": "suspend", "reason": "Repeated harassment in event chat"}).status_code == 200
    assert client.get("/auth/me", headers=mh).status_code == 401
    assert client.post("/auth/login", json={"email": member_email, "password": member_password}).status_code == 401
    assert client.post(status, headers=ah, json={"action": "restore", "reason": "Wrong button pressed here"}).status_code == 409
    assert client.post(f"/auth/admin/users/{admin_id}/status", headers=ah,
                       json={"action": "suspend", "reason": "Trying to suspend myself"}).status_code == 409
    assert client.post(status, headers=ah, json={"action": "reactivate", "reason": "Appeal accepted after review"}).status_code == 200
    assert client.post("/auth/login", json={"email": member_email, "password": member_password}).status_code == 200
    mh = member_login()

    # Deleting an organiser archives the account AND every event it organises,
    # emailing ticket holders of the upcoming ones.
    second = client.post("/event", headers=organizer_login(), json={"organizer_id": organizer, "title": "Second organiser event",
                         "start_date": "2031-03-01T12:00:00", "end_date": "2031-03-01T14:00:00", "capacity": 5,
                         "price": 0, "currency": "EUR", "status": "published"}).json()["id"]
    book(second)
    mails_before = outbox()
    org_status = f"/auth/admin/users/{organizer}/status"
    gone = client.post(org_status, headers=ah, json={"action": "delete", "reason": "Organiser ran repeated scam listings"})
    assert gone.status_code == 200 and gone.json()["state"] == "deleted", gone.text
    assert client.get("/auth/admin/users", headers=ah, params={"state": "deleted", "q": "console-organizer"}).json()["total"] == 1
    assert client.get("/auth/admin/users", headers=ah, params={"state": "suspended", "q": "console-organizer"}).json()["total"] == 0
    assert client.get("/auth/me", headers=oh).status_code == 401
    assert client.get(f"/event/{second}").status_code == 404
    assert client.get(f"/event/{event_id}").status_code == 404
    assert outbox() == mails_before + 1
    assert any(n["title"] == "Second organiser event has been cancelled" for n in notices())
    assert client.post(org_status, headers=ah, json={"action": "reactivate", "reason": "Wrong button pressed here"}).status_code == 409
    back = client.post(org_status, headers=ah, json={"action": "restore", "reason": "Identity verified, account reinstated"})
    assert back.status_code == 200 and back.json()["state"] == "active"
    assert client.get(f"/event/{second}").status_code == 404

    # Content: validated, versioned, public to read.
    slot = "/user/admin/content/announcement"
    assert client.put(slot, headers=ah, json={"value": {"enabled": True, "message": "Hi", "link_href": "javascript:alert(1)"},
                                              "reason": "Holiday announcement"}).status_code == 422
    assert client.put(slot, headers=ah, json={"value": {"enabled": True, "message": "Hi", "colour": "red"},
                                              "reason": "Holiday announcement"}).status_code == 422
    assert client.put("/user/admin/content/home_hero", headers=ah, json={"value": {"headline": ["a" * 27]},
                      "reason": "Hero copy refresh"}).status_code == 422
    hero = client.put("/user/admin/content/home_hero", headers=ah, json={"value": {"headline": ["Plans for tonight?"],
                      "bold": "We have some.", "text": " Near you.", "text_with_count": " {count} events."}, "reason": "Hero copy refresh"})
    assert hero.status_code == 200, hero.text
    saved = client.put(slot, headers=ah, json={"value": {"enabled": True, "message": "Closed on 25 December", "link_href": "/explore"},
                                               "reason": "Holiday announcement"})
    assert saved.status_code == 200 and saved.json()["version"] == 1, saved.text
    assert client.put(slot, headers=ah, json={"value": {"enabled": False}, "reason": "Holiday is over now"}).json()["version"] == 2
    assert client.get("/user/content").json()["announcement"]["enabled"] is False
    history = client.get(f"{slot}/history", headers=ah).json()
    assert [h["version"] for h in history] == [2, 1] and history[1]["value"]["message"] == "Closed on 25 December"

    # The audit log holds every change above, newest first, with who and why.
    audit = client.get("/user/admin/audit", headers=ah, params={"limit": 200}).json()
    mine = [e for e in audit if e["actor_email"] == admin_email]
    actions = [e["action"] for e in mine]
    assert actions[:12] == ["content.update", "content.update", "content.update", "user.restore", "user.delete",
                            "event.delete", "event.delete", "user.reactivate", "user.suspend", "event.restore", "event.delete"], actions
    first = mine[10]
    assert first["reason"] == "Misleading listing reported twice" and first["details"]["ticket_holders_notified"] is True
    assert {e["details"]["title"] for e in mine[5:7]} == {"Moderation target event", "Second organiser event"}
    assert all(e["details"].get("via") == "account deleted" for e in mine[5:7])
