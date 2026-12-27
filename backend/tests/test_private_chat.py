"""Real gateway/service journeys: private two-way chat and third-account isolation."""
from concurrent.futures import ThreadPoolExecutor
import sqlite3
from uuid import uuid4

from backend.tests.test_core_integration import core, approve_organizer  # noqa: F401
from backend.tests.test_security_hardening import account, PROFILE, published_event


def test_private_chat_end_to_end(core):
    client, restart = core
    owner, oh, *_ = account(client, 'private-organiser')
    attendee, ah, *_ = account(client, 'private-attendee')
    other, bh, *_ = account(client, 'other-attendee')
    outsider, xh, *_ = account(client, 'unregistered-outsider')
    assert client.post(f'/user/{owner}/organizer', headers=oh, json=PROFILE).status_code == 201
    approve_organizer(client, owner)
    event = published_event(client, owner, oh, 'Private conversation QA')
    for user, headers in [(attendee, ah), (other, bh)]:
        assert client.post('/ticket/book', headers=headers, json={
            'event_id': event, 'user_id': user, 'quantity': 1, 'request_id': str(uuid4())}).status_code == 201
    start = f'/event/{event}/conversations'
    assert client.post(start, json={}).status_code == 401
    assert client.post(start, headers=xh, json={}).status_code == 403
    assert client.post(start, headers=ah, json={'attendee_id': other}).status_code == 403
    assert client.post(start, headers=oh, json={}).status_code == 422
    assert client.post(start, headers=oh, json={'attendee_id': outsider}).status_code == 403
    room = client.post(start, headers=ah, json={})
    assert room.status_code == 200, room.text
    room = room.json()['id']
    assert client.post(start, headers=oh, json={'attendee_id': attendee}).json()['id'] == room
    # Concurrent open/retry resolves to one stable private conversation.
    with ThreadPoolExecutor(4) as executor:
        ids = list(executor.map(lambda _: client.post(start, headers=ah, json={}).json()['id'], range(4)))
    assert set(ids) == {room}
    second = client.post(start, headers=oh, json={'attendee_id': other}).json()['id']
    assert second != room
    url = f'/event/conversations/{room}/messages'
    read = f'/event/conversations/{room}/read'
    request_id = str(uuid4())
    question = {'request_id': request_id, 'content': 'Private question for the organiser'}
    sent = client.post(url, headers=ah, json=question)
    assert sent.status_code == 201, sent.text
    assert client.post(url, headers=ah, json=question).json() == sent.json()
    assert client.post(url, headers=oh, json=question).status_code == 409
    assert client.post(url, headers=ah, json={**question, 'content': 'changed'}).status_code == 409
    assert client.post(url, headers=ah, json={**question, 'request_id': str(uuid4()), 'sender_id': owner}).status_code == 422
    assert client.post(url, headers=ah, json={'request_id': str(uuid4()), 'content': '   '}).status_code == 422
    assert client.post(url, headers=ah, json={'request_id': str(uuid4()), 'content': 'x' * 4001}).status_code == 422
    for headers in [bh, xh]:
        assert client.get(url, headers=headers).status_code == 404
        assert client.get(url, headers=headers, params={'before': '2099-01-01'}).status_code == 404
        assert client.post(url, headers=headers, json=question).status_code == 404
        assert client.post(read, headers=headers, json={'message_id': sent.json()['id']}).status_code == 404
        assert all(r['id'] != room for r in client.get('/event/rooms', headers=headers).json())
    assert client.get(f'/event/conversations/{second}/messages', headers=bh).json() == []
    inbox = client.get('/event/rooms', headers=oh).json()
    assert next(r for r in inbox if r['id'] == room)['unread_count'] == 1
    assert client.post(read, headers=oh, json={'message_id': sent.json()['id']}).status_code == 200
    reply = client.post(url, headers=oh, json={'request_id': str(uuid4()), 'content': 'Private answer for this attendee'})
    assert reply.status_code == 201
    restart('event')
    history = client.get(url, headers=ah).json()
    assert [m['content'] for m in history] == [question['content'], 'Private answer for this attendee']
    assert [m['is_organizer'] for m in history] == [False, True]
    assert client.get('/event/rooms', headers=ah).json()[0]['unread_count'] == 1
    assert client.post(read, headers=ah, json={'message_id': history[-1]['id']}).status_code == 200
    assert client.get('/event/rooms', headers=ah).json()[0]['unread_count'] == 0
    # A stale read cursor never marks a newer reply as seen.
    third = client.post(url, headers=oh, json={'request_id': str(uuid4()), 'content': 'Second reply'})
    assert third.status_code == 201
    assert client.post(read, headers=ah, json={'message_id': history[0]['id']}).status_code == 200
    assert client.get('/event/rooms', headers=ah).json()[0]['unread_count'] == 1
    # Legacy group content stays in storage, never migrates into a private thread.
    with sqlite3.connect(client.qa_database_root / 'event.db') as db:
        db.execute('INSERT INTO event_messages (id,event_id,user_id,name,content,created_at) VALUES (?,?,?,?,?,?)',
                   (uuid4().hex, event.replace('-', ''), other.replace('-', ''), 'Legacy', 'SHARED LEGACY SECRET', '2026-01-01'))
        db.commit()
    for headers in [ah, oh, bh]:
        assert client.get(f'/event/{event}/messages', headers=headers).status_code == 410
        assert client.post(f'/event/{event}/messages', headers=headers, json={'content': 'old client'}).status_code == 410
    assert 'SHARED LEGACY SECRET' not in client.get(url, headers=ah).text
    assert client.post(f'/event/{event}/chat', headers=ah, json={'user_id': attendee, 'message': 'Hello'}).status_code == 404
    # Archiving an event closes its threads and removes them from both inboxes.
    with sqlite3.connect(client.qa_database_root / 'event.db') as db:
        db.execute('UPDATE events SET deleted_at=? WHERE id=?', ('2026-01-01', event.replace('-', '')))
        db.commit()
    assert client.get(url, headers=ah).status_code == 404
    assert client.get('/event/rooms', headers=ah).json() == []
