from copy import deepcopy
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

from backend.shared.free_events import (collect, coordinates, deduplicate, instant, normalize_helsinki,
                                       normalize_openagenda, safe_provider_url)
from backend.tests.test_core_integration import core

SINCE = datetime(2035, 12, 25, tzinfo=timezone.utc)


def oa():
    return {'uid': 'free-qa', 'title_fr': 'Concert de quartier',
            'canonicalurl': 'https://openagenda.com/test/events/free-qa',
            'location_countrycode': 'BE', 'location_city': 'Brussels',
            'location_name': 'Local hall', 'location_coordinates': {'lat': 50.85, 'lon': 4.35},
            'timings': '[{"begin":"2035-12-24T10:00:00+01:00","end":"2035-12-24T12:00:00+01:00"},'
                       '{"begin":"2035-12-26T14:00:00+01:00","end":"2035-12-26T16:00:00+01:00"},'
                       '{"begin":"2035-12-28T14:00:00+01:00","end":"2035-12-28T16:00:00+01:00"}]',
            'status': '{"id":1}', 'originagenda_title': 'Municipal calendar',
            'description_fr': '<p>Real provider description.</p><script>hidden</script>',
            'updatedat': '2035-12-20T12:00:00Z', 'imagecredits': 'Local photographer'}


def hel():
    return {'id': 'helsinki:free-qa', 'name': {'en': '', 'fi': 'Helsinki concert'},
            'start_time': '2035-12-26T17:00:00Z', 'end_time': '2035-12-26T19:00:00Z',
            'event_status': 'EventScheduled', 'super_event_type': None,
            'info_url': {'en': 'https://www.hel.fi/en/events/free-qa'},
            'description': {'en': 'Public event'},
            'location': {'name': {'en': 'City hall'}, 'address_locality': {'en': 'Helsinki'},
                         'position': {'coordinates': [24.94, 60.17]}}}


def test_real_next_session_and_local_timezone_without_invented_span():
    result = normalize_openagenda(oa(), since=SINCE)
    assert result['start_date'] == '2035-12-26T13:00:00+00:00'
    assert result['end_date'] == '2035-12-26T15:00:00+00:00'
    assert result['timezone'] == 'Europe/Brussels'
    assert result['source'] == 'openagenda' and result['external_id'] == 'free-qa'
    assert result['price'] == 0 and result['location']['price_known'] is False
    assert 'Municipal calendar' in result['description'] and 'Local photographer' in result['description']
    assert 'Source updated: 2035' in result['description'] and 'hidden' not in result['description']
    again = normalize_openagenda(oa(), since=datetime(2035, 12, 27, tzinfo=timezone.utc))
    assert again['external_id'] == result['external_id']
    assert again['start_date'].startswith('2035-12-28')


@pytest.mark.parametrize('change', [
    {'timings': 'invalid'}, {'timings': '[]'}, {'status': '{"id":99}'},
    {'location_coordinates': {'lat': None, 'lon': 4}},
    {'location_countrycode': 'US'}, {'canonicalurl': 'https://openagenda.com.evil.example/a'},
])
def test_invalid_or_unlicensed_scope_is_skipped(change):
    assert normalize_openagenda({**oa(), **change}, since=SINCE) is None


def test_cancellations_and_real_helsinki_venue_and_language_fallback():
    assert normalize_openagenda({**oa(), 'status': '{"id":4}'}, since=SINCE)['status'] == 'cancelled'
    result = normalize_helsinki(hel(), since=SINCE)
    assert result['title'] == 'Helsinki concert' and result['language'] == 'Finnish'
    assert result['timezone'] == 'Europe/Helsinki' and result['location']['latitude'] == 60.17
    assert normalize_helsinki({**hel(), 'event_status': 'EventCancelled'}, since=SINCE)['status'] == 'cancelled'
    for change in [{'start_time': '2035-12-26'}, {'end_time': None}, {'deleted': True},
                   {'super_event_type': 'recurring'}, {'start_time': '2020-01-01T10:00:00Z'}]:
        assert normalize_helsinki({**hel(), **change}, since=SINCE) is None


def test_url_and_coordinate_boundaries():
    for source in ('openagenda', 'helsinki'):
        for value in ('javascript:alert(1)', 'http://openagenda.com/a',
                      'https://user:pw@hel.fi/a', 'https://hel.fi:8000/a', 'https://hel.fi.evil.example/a'):
            assert safe_provider_url(source, value) is None
    assert safe_provider_url('unknown', 'https://hel.fi/a') is None
    assert coordinates(float('nan'), 4) is None and coordinates(50, float('inf')) is None
    assert instant('2035-12-26') is None and instant('2035-12-26T10:00:00') is None


def test_syndicated_duplicates_hide_reversibly_but_other_sessions_remain():
    first = normalize_openagenda(oa(), since=SINCE)
    duplicate = {**deepcopy(first), 'external_id': 'zz-copy'}
    different_end = {**deepcopy(first), 'external_id': 'zz-copy-end', 'end_date': '2035-12-26T17:00:00+00:00'}
    other_time = {**deepcopy(first), 'external_id': 'other-time', 'start_date': '2035-12-27T13:00:00+00:00'}
    other_place = {**deepcopy(first), 'external_id': 'other-place',
                   'location': {**first['location'], 'latitude': 51.1}}
    rows = deduplicate([duplicate, different_end, other_time, first, other_place])
    assert first['visibility'] == 'public' and duplicate['visibility'] == 'unlisted'
    assert different_end['visibility'] == 'unlisted'
    assert other_time['visibility'] == other_place['visibility'] == 'public'
    assert len(rows) == 5  # Source history remains, no deletion.


def test_provider_attendance_mode_is_preserved():
    assert normalize_openagenda({**oa(), 'attendancemode': '{"id":2}'}, since=SINCE)['event_type'] == 'Online'
    assert normalize_openagenda({**oa(), 'attendancemode': '{"id":3}'}, since=SINCE)['event_type'] == 'Hybrid'


def test_country_fairness_deduplication_and_independent_source_failure():
    def fetch(url):
        query = parse_qs(urlsplit(url).query)
        if 'group_by' in query:
            return {'results': [{'location_countrycode': 'BE'}, {'location_countrycode': 'NL'}]}
        if 'api.hel.fi' in url:
            raise RuntimeError('HTTP 503 from event service')
        if "'BE'" in query['where'][0]:
            return {'results': [oa(), deepcopy(oa())]}
        if "'NL'" in query['where'][0]:
            return {'results': [{**oa(), 'uid': 'nl', 'location_countrycode': 'NL'}]}
        return {'results': []}
    events, errors = collect(since=SINCE, fetch=fetch, per_country=2, pages=1)
    assert len(events) == 2 and {e['location']['country'] for e in events} == {'BE', 'NL'}
    assert errors == [{'scope': 'FI-Helsinki', 'error': 'HTTP 503 from event service'}]


def test_private_import_resync_discovery_and_cancellation(core):
    client, restart = core
    event = normalize_openagenda(oa(), since=SINCE)
    endpoint = client.event_internal_url + '/events/ingest'
    assert client.post('/event/ingest', json=event).status_code == 401
    with httpx.Client(trust_env=False) as private:
        assert private.post(endpoint, json=event).status_code == 403
        headers = {'X-Internal-Key': client.internal_api_key}
        response = private.post(endpoint, json=event, headers=headers)
        assert response.status_code == 200, response.text
        identifier = response.json()['id']
        response = private.post(endpoint, json=event, headers=headers)
        assert response.status_code == 200 and response.json()['id'] == identifier
        found = client.get('/event/search', params={'q': 'Concert de quartier', 'lat': 50.85, 'lng': 4.35}).json()
        assert len(found) == 1 and found[0]['id'] == identifier
        assert 'free' not in found[0]['badge_types']
        assert private.post(endpoint, json={**event, 'event_website': 'https://openagenda.com.evil.example/a'}, headers=headers).status_code == 422
        assert private.post(endpoint, json={**event, 'source': 'native'}, headers=headers).status_code == 422
        assert private.post(endpoint, json={**event, 'status': 'cancelled'}, headers=headers).status_code == 200
        assert client.get('/event/search', params={'q': 'Concert de quartier'}).json() == []
        restart('event')
        assert client.get('/event/' + identifier).json()['status'] == 'cancelled'
