from copy import deepcopy
from datetime import datetime, timedelta, timezone
import json
import sqlite3

import httpx
import pytest
from backend.shared.blr_events import normalize, collect, read_rows, topic
from backend.shared.free_events import safe_provider_url
from backend.tests.test_core_integration import core

SINCE = datetime(2035, 1, 1, tzinfo=timezone.utc)
UNTIL = SINCE + timedelta(days=180)


def row():
    return {'@type': 'MusicEvent', 'name': 'BLR feed QA Carnatic concert',
            'url': 'https://iiwc.in/event/carnatic-concert/',
            'startDate': '2035-01-03T18:00:00+05:30', 'endDate': '2035-01-03T20:00:00+05:30',
            'eventStatus': 'https://schema.org/EventScheduled',
            'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
            'keywords': ['LIVE-MUSIC'], 'offers': {'price': '0', 'priceCurrency': 'INR'},
            'location': {'name': 'Published Hall', 'address': {'addressCountry': 'IN',
                'addressLocality': 'Bengaluru', 'streetAddress': 'Published Road'},
                'geo': {'latitude': 12.97, 'longitude': 77.59}}}


def test_music_travel_and_non_events():
    r = row()
    assert topic(r) == 'Music'
    for tags in [['OUTDOORS/HERITAGE-WALK'], ['OUTDOORS/NATURE-WALK'], ['OUTDOORS/TREK']]:
        assert topic({**r, '@type': 'Event', 'keywords': tags}) == 'Travel'
    assert topic({**r, '@type': 'LiteraryEvent', 'name': 'Travel & Adventure book discussion'}) is None
    assert topic({**r, '@type': 'SportsEvent', 'keywords': ['OUTDOORS/HERITAGE-WALK', 'FITNESS/RUNNING']}) is None
    assert topic({**r, 'keywords': ['LOW-QUALITY']}) is None
    assert topic({**r, '@type': 'EducationEvent', 'name': 'Cooking and tournament'}) is None


def test_published_hours_real_point_credits_and_stable_sessions():
    r = row()
    original = deepcopy(r)
    event = normalize(r, since=SINCE, until=UNTIL)
    assert event['category'] == 'Music' and event['currency'] == 'INR'
    assert event['start_date'] == '2035-01-03T12:30:00+00:00'
    assert event['location']['latitude'] == 12.97
    assert event['location']['source_price'] is None
    assert 'ODbL 1.0' in event['description'] and 'sources/blr-today/export' in event['description']
    assert event['image_url'] is None and r == original
    assert normalize(r, since=SINCE, until=UNTIL)['external_id'] == event['external_id']
    second = {**r, 'startDate': '2035-01-04T18:00:00+05:30', 'endDate': '2035-01-04T20:00:00+05:30'}
    assert normalize(second, since=SINCE, until=UNTIL)['external_id'] != event['external_id']


def test_rejects_missing_dates_geo_online_or_external_countries():
    for changes in [{'startDate': '2035-01-03'}, {'endDate': None}, {'eventStatus': 'EventPostponed'},
                    {'url': 'https://iiwc.in.evil.test/a'}, {'url': 'http://iiwc.in/a'},
                    {'eventAttendanceMode': 'OnlineEventAttendanceMode'}, {'location': {}},
                    {'startDate': '2034-01-03T18:00:00+05:30'}]:
        assert normalize({**row(), **changes}, since=SINCE, until=UNTIL) is None
    for changes in [{'addressCountry': 'NP'}, {'addressLocality': ''}]:
        r = row(); r['location']['address'].update(changes)
        assert normalize(r, since=SINCE, until=UNTIL) is None
    r = row(); r['location']['geo'] = {'latitude': 0, 'longitude': 0}
    assert normalize(r, since=SINCE, until=UNTIL) is None
    for url in ['https://iiwc.in:8443/a', 'https://user:pass@iiwc.in/a', 'javascript:alert(1)']:
        assert safe_provider_url('blr-today', url) is None


def database(rows):
    with sqlite3.connect(':memory:') as db:
        db.execute('create table events(url text, event_json text)')
        db.executemany('insert into events values (?,?)', [(r['url'], json.dumps(r)) for r in rows])
        return db.serialize()


def test_download_parse_quota_failure_and_freshness():
    body = database([row()])
    assert read_rows(body) == [row()]
    recent = {'published_at': datetime.now(timezone.utc).isoformat()}
    events, errors = collect(since=SINCE, until=UNTIL, fetch=lambda _: recent, fetch_bytes=lambda: body)
    assert len(events) == 1 and not errors
    assert collect(since=SINCE, until=UNTIL, fetch=lambda _: recent, fetch_bytes=lambda: body, quota=0) == ([], [])
    for fetch, fetch_bytes in [(lambda _: {'published_at': '2020-01-01T00:00:00Z'}, lambda: body),
                               (lambda _: recent, lambda: b'not sqlite')]:
        events, errors = collect(since=SINCE, until=UNTIL, fetch=fetch, fetch_bytes=fetch_bytes)
        assert events == [] and errors[0]['scope'] == 'blr-today'


def test_ingestion_filters_upsert_cancellation_and_open_export(core):
    client, _ = core
    event = normalize(row(), since=SINCE, until=UNTIL)
    travel = normalize({**row(), '@type': 'Event', 'name': 'BLR feed QA Heritage walk',
                        'keywords': ['OUTDOORS/HERITAGE-WALK']}, since=SINCE, until=UNTIL)
    travel['external_id'] += '-travel'
    with httpx.Client(trust_env=False) as private:
        url = client.event_internal_url + '/events/ingest'
        headers = {'X-Internal-Key': client.internal_api_key}
        for entry in [event, travel]:
            first = private.post(url, json=entry, headers=headers)
            assert first.status_code == 200, first.text
            again = private.post(url, json=entry, headers=headers)
            assert again.json()['id'] == first.json()['id']
        assert private.post(url, json=event).status_code == 403
        def search(**params):
            r = client.get('/event/search', params={'q': 'BLR feed QA', **params})
            assert r.status_code == 200, r.text
            return r.json()
        assert [r['category'] for r in search(category='Music', lat=12.97, lng=77.59, radius=5)] == ['Music']
        assert [r['category'] for r in search(category='Travel')] == ['Travel']
        assert len(search(category='Music,Travel')) == 2
        for filters in [{'category': 'Technology'}, {'event_type': 'Online'}, {'lat': 0, 'lng': 0, 'radius': 5},
                        {'date_from': '2036-01-01'}, {'price_max': 0}]:
            assert search(**filters) == []
        from backend.tests.test_free_events import oa
        from backend.shared.free_events import normalize_openagenda
        other = normalize_openagenda(oa(), since=SINCE)
        assert private.post(url, json=other, headers=headers).status_code == 200
        export = client.get('/event/sources/blr-today/export')
        assert export.status_code == 200, export.text
        data = export.json()
        assert 'odbl' in data['license'] and len(data['events']) == 2
        assert all('organizer_id' not in e and 'email' not in e for e in data['events'])
        assert private.post(url, json={**event, 'status': 'cancelled'}, headers=headers).status_code == 200
        assert search(category='Music') == []
        assert len(client.get('/event/sources/blr-today/export').json()['events']) == 2


def test_hyderabad_chain_template_uses_official_venue_point_without_changing_identity():
    import hashlib
    from backend.shared.free_events import instant
    r = row()
    r['name'] = 'BLR feed QA Windmills Music Night - HYD'
    r['url'] = 'https://www.total-environment.com/music-and-events/example-hyd'
    r['location'] = {'name': 'Windmills Craftworks',
        'address': {'addressCountry': 'India', 'addressLocality': 'Raheja Commerzone',
                    'streetAddress': 'Windmills Craftworks, Raheja Commerzone, Knowledge City, Rai Durg, Hyderabad - 500032'},
        'geo': {'latitude': 12.98253, 'longitude': 77.72177}}
    old_id = hashlib.sha256((r['url']+'|'+instant(r['startDate']).isoformat()+'|'+str(r['location']['geo'])).encode()).hexdigest()
    event = normalize(r, since=SINCE, until=UNTIL)
    assert event['external_id'] == old_id
    assert event['location']['city'] == 'Hyderabad'
    assert event['location']['latitude'] == 17.429903
    assert event['location']['longitude'] == 78.381441
    assert 'venue_coordinate_source' in event['location']
    assert 'official venue map' in event['description']
    # No generic city-centre substitution for another venue with mismatched data.
    r['location']['name'] = 'Unverified Hall'
    assert normalize(r, since=SINCE, until=UNTIL) is None


def test_corrected_venue_moves_existing_event_between_city_radius_results(core):
    client, _ = core
    r = row()
    r['name'] = 'Venue correction QA Windmills concert HYD'
    r['url'] = 'https://www.total-environment.com/music-and-events/venue-correction-hyd'
    r['location'] = {'name': 'Windmills Craftworks',
        'address': {'addressCountry': 'India', 'addressLocality': 'Raheja Commerzone',
                    'streetAddress': 'Windmills Craftworks, Raheja Commerzone, Hyderabad'},
        'geo': {'latitude': 12.98253, 'longitude': 77.72177}}
    corrected = normalize(r, since=SINCE, until=UNTIL)
    old = {**corrected, 'location': {**corrected['location'], 'latitude': 12.98253, 'longitude': 77.72177}}
    with httpx.Client(trust_env=False) as private:
        url = client.event_internal_url + '/events/ingest'
        headers = {'X-Internal-Key': client.internal_api_key}
        before = private.post(url, json=old, headers=headers)
        after = private.post(url, json=corrected, headers=headers)
        assert before.status_code == after.status_code == 200
        assert before.json()['id'] == after.json()['id']
    for lat, lng, expected in [(17.385, 78.4867, 1), (12.9716, 77.5946, 0)]:
        response = client.get('/event/search', params={'q': 'Venue correction QA', 'category': 'Music',
                                                      'lat': lat, 'lng': lng, 'radius': 100})
        assert response.status_code == 200 and len(response.json()) == expected
