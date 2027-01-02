from copy import deepcopy
from datetime import datetime, timedelta, timezone
from tempfile import TemporaryDirectory
from backend.shared.india_events import normalize, collect, event_schema, hours

SINCE = datetime(2035, 1, 1, tzinfo=timezone.utc)
UNTIL = SINCE + timedelta(days=180)
URL = 'https://techsnap.in/events/a-workshop-123'


def row():
    return dict(title='Cloud developer workshop', url=URL, start_date='2035-01-03', end_date=None,
                start_time_ist='10:00', end_time_ist='12:00', mode='in_person', country='India',
                city='Bangalore', venue='Published venue', address='Published street', topics=['workshops'], free=False)


def schema():
    return {'@type': 'EducationEvent', 'url': URL, 'eventStatus': 'https://schema.org/EventScheduled',
            'location': {'address': {'addressCountry': 'IN'}, 'geo': {'latitude': 12.9, 'longitude': 77.6}}}


def test_exact_ist_venue_unknown_price_and_attribution():
    original = row()
    saved = deepcopy(original)
    event = normalize(original, schema(), since=SINCE, until=UNTIL)
    assert event['start_date'] == '2035-01-03T10:00:00+05:30'
    assert event['location']['latitude'] == 12.9
    assert event['location']['name'] == 'Published venue'
    assert event['location']['source_price'] is None
    assert event['category'] == 'Technology' and event['currency'] == 'INR'
    assert 'CC BY 4.0' in event['description'] and 'techsnap.in/events' in event['description']
    assert original == saved


def test_free_business_online_and_hybrid():
    for mode, expected in [('online', 'Online'), ('hybrid', 'Hybrid')]:
        event = normalize({**row(), 'mode': mode, 'free': True, 'topics': ['startup-events']}, schema(), since=SINCE, until=UNTIL)
        assert event['category'] == 'Business' and event['event_type'] == expected
        assert event['location']['source_price']['min'] == 0
        assert event['location']['latitude'] == (0 if mode == 'online' else 12.9)


def test_never_invents_hours_prices_or_venue_points():
    for changes in [{'start_time_ist': None}, {'end_time_ist': None}, {'end_time_ist': '09:00'},
                    {'country': 'USA'}, {'mode': 'unknown'}, {'url': 'https://techsnap.in.evil.test/a'},
                    {'start_date': '2034-01-01'}]:
        assert normalize({**row(), **changes}, schema(), since=SINCE, until=UNTIL) is None
    for changes in [{'location': {}}, {'url': URL + 'wrong'}]:
        assert normalize(row(), {**schema(), **changes}, since=SINCE, until=UNTIL) is None


def test_cancelled_source_is_preserved_for_unpublishing():
    event = normalize(row(), {**schema(), 'eventStatus': 'https://schema.org/EventCancelled'}, since=SINCE, until=UNTIL)
    assert event['status'] == 'cancelled'


def test_schema_identity_and_persistent_cache():
    import json
    html = '<script type="application/ld+json">' + json.dumps({'@graph': [schema()]}) + '</script>'
    assert event_schema(html, URL)['url'] == URL
    assert event_schema(html, URL + '-wrong') == {}
    calls = []
    def fetch_text(url):
        calls.append(url)
        return html
    with TemporaryDirectory() as root:
        for _ in range(2):
            rows, errors = collect(since=SINCE, until=UNTIL, fetch=lambda _: {'items': [row()]}, fetch_text=fetch_text, cache_path=root+'/cache.json')
            assert len(rows) == 1 and not errors
    assert calls == [URL]


def test_failure_is_isolated():
    def fail(_):
        raise RuntimeError('HTTP 503')
    assert collect(since=SINCE, until=UNTIL, fetch=fail)[1][0]['scope'] == 'techsnap'


def test_explicit_online_label_overrides_geocoded_physical_fallback():
    for raw, data in [({**row(), 'title': 'Community meetup (Online)'}, schema()),
                      (row(), {**schema(), 'eventAttendanceMode': 'https://schema.org/OnlineEventAttendanceMode'})]:
        event = normalize(raw, data, since=SINCE, until=UNTIL)
        assert event['event_type'] == 'Online'
        assert event['location']['city'] == 'Online'
        assert event['location']['name'] == 'Online'
        assert event['location']['latitude'] == event['location']['longitude'] == 0
        assert event['location']['address'] == ''


def test_coverage_scans_beyond_first_sixty_and_interleaves_cities():
    import json
    rows = [{**row(), 'city': 'Bengaluru', 'url': URL + str(i)} for i in range(65)]
    rows += [{**row(), 'city': 'Mumbai', 'url': URL + '-mumbai'}]
    def detail(url):
        return '<script type="application/ld+json">' + json.dumps({**schema(), 'url': url}) + '</script>'
    with TemporaryDirectory() as root:
        events, errors = collect(since=SINCE, until=UNTIL, quota=2,
            fetch=lambda _: {'items': rows}, fetch_text=detail, cache_path=root+'/cache.json')
    assert not errors
    assert {e['location']['city'] for e in events} == {'Bengaluru', 'Mumbai'}
