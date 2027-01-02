"""Provider facts, time zones, attribution, admission and failure isolation."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import patch

from backend.shared.global_events import (collect, calendar_rows, normalize_foss,
    normalize_gridzae, normalize_nyc, nyc_time)
from backend.shared.source_price import source_price

SINCE = datetime(2035, 12, 25, tzinfo=timezone.utc)
UNTIL = SINCE + timedelta(days=180)


def nyc():
    return {'guid': '12345', 'title': 'Park fitness class',
            'starttime': '2035-12-26T09:00:00.000', 'endtime': '2035-12-26T10:00:00.000',
            'coordinates': '40.7,-73.9', 'location': 'Community centre',
            'link': {'url': 'http://www.nycgovparks.org/events/2035/12/26/fitness'},
            'description': '<p>Provider facts</p><script>hidden</script>', 'categories': 'Fitness | Sports'}


def grid():
    return {'title': 'Community developer workshop', 'start': '2035-12-26T19:00:00+04:00',
            'end': '2035-12-26T21:00:00+04:00', 'page': 'https://gridzae.com/events/workshop',
            'status': 'scheduled', 'format': 'in-person', 'emirate': 'dubai',
            'venue': {'lat': 25.2, 'lng': 55.3, 'name': 'Published venue'},
            'price': {'type': 'unknown'}, 'image': 'https://example.com/image.jpg'}


def foss():
    return {'UID': 'test-event', 'SUMMARY': 'FOSS community meetup',
            'DTSTART': '20351226T043000Z', 'DTEND': '20351226T063000Z',
            'URL': 'https://fossunited.org/c/lucknow/meetup',
            'LOCATION': 'Published venue\nhttps://osmapp.org/26.86196,81.03061'}


class GlobalFeedTests(TestCase):
    def test_nyc_uses_provider_local_time_and_unknown_admission(self):
        original = nyc()
        result = normalize_nyc(original, since=SINCE, until=UNTIL)
        self.assertEqual(result['start_date'], '2035-12-26T14:00:00+00:00')
        self.assertEqual(result['timezone'], 'America/New_York')
        self.assertEqual(result['location']['country'], 'US')
        self.assertEqual(result['currency'], 'USD')
        self.assertEqual(result['location']['name'], 'Community centre')
        self.assertIsNone(source_price(result))
        self.assertIn('NYC Open Data', result['description'])
        self.assertNotIn('hidden', result['description'])
        self.assertIsNone(result['image_url'])
        self.assertTrue(original['link']['url'].startswith('http://'))

    def test_nyc_rejects_bad_locations_urls_and_unsupported_hours(self):
        for change in [{'coordinates': 'nan,-73.9'}, {'coordinates': '50,4'},
                       {'starttime': '2035-12-26'}, {'endtime': None},
                       {'link': {'url': 'https://nycgovparks.org.evil.test/a'}}]:
            with self.subTest(change=change):
                self.assertIsNone(normalize_nyc({**nyc(), **change}, since=SINCE, until=UNTIL))
        self.assertIsNone(nyc_time('2035-03-11T02:30:00'))
        self.assertIsNone(nyc_time('2035-11-04T01:30:00'))

    def test_gridzae_preserves_price_cancellation_and_mode(self):
        original = grid()
        before = deepcopy(original)
        result = normalize_gridzae(original, since=SINCE, until=UNTIL)
        self.assertEqual(result['start_date'], '2035-12-26T15:00:00+00:00')
        self.assertEqual(result['location']['discovery_region'], 'Middle East')
        self.assertEqual(result['location']['name'], 'Published venue')
        self.assertIsNone(source_price(result))
        self.assertIsNone(result['image_url'])
        self.assertIn('Gridzae', result['description'])
        self.assertEqual(original, before)
        for price, expected in [({'type': 'free'}, 0),
                                ({'type': 'paid', 'amount': 120, 'currency': 'AED'}, 120)]:
            row = normalize_gridzae({**original, 'price': price, 'status': 'cancelled'}, since=SINCE, until=UNTIL)
            self.assertEqual(row['status'], 'cancelled')
            self.assertEqual(source_price(row)['min'], expected)
        online = normalize_gridzae({**original, 'format': 'online', 'venue': None, 'emirate': None}, since=SINCE, until=UNTIL)
        self.assertEqual(online['event_type'], 'Online')
        self.assertEqual(online['location']['latitude'], 0)
        self.assertIsNone(normalize_gridzae({**original, 'venue': None}, since=SINCE, until=UNTIL))

    def test_foss_only_uses_published_exact_points_and_utc_hours(self):
        result = normalize_foss(foss(), since=SINCE, until=UNTIL)
        self.assertEqual(result['location']['country'], 'IN')
        self.assertEqual(result['timezone'], 'Asia/Kolkata')
        self.assertEqual(result['location']['latitude'], 26.86196)
        self.assertEqual(result['location']['name'], 'Published venue')
        self.assertIsNone(source_price(result))
        self.assertIn('OpenStreetMap', result['description'])
        self.assertIsNone(normalize_foss({**foss(), 'LOCATION': 'City only'}, since=SINCE, until=UNTIL))
        self.assertIsNone(normalize_foss({**foss(), 'DTSTART': '20351226'}, since=SINCE, until=UNTIL))
        online = normalize_foss({**foss(), 'LOCATION': '', 'CATEGORIES': 'Online'}, since=SINCE, until=UNTIL)
        self.assertEqual(online['event_type'], 'Online')
        self.assertEqual(online['location']['city'], 'Online')

    def test_indian_venue_objects_recover_technology_events_without_city_centres(self):
        for url, lat, lng in [
            ('https://osmapp.org/relation/10561893', 13.0111910, 74.7960578),
            ('https://www.openstreetmap.org/node/12715217654', 28.6150618, 77.3654257),
        ]:
            with self.subTest(url=url):
                raw = {**foss(), 'LOCATION': 'Published venue\n' + url}
                event = normalize_foss(raw, since=SINCE, until=UNTIL)
                self.assertEqual(event['location']['latitude'], lat)
                self.assertEqual(event['location']['longitude'], lng)
                self.assertEqual(event['category'], 'Technology')
                self.assertIn('OpenStreetMap', event['description'])
        for url in ['https://osmapp.org/relation/999999',
                    'https://osmapp.org/relation/105618930',
                    'https://openstreetmap.org.evil.test/node/12715217654',
                    'https://osmapp.org/relation/10561893other']:
            self.assertIsNone(normalize_foss({**foss(), 'LOCATION': url}, since=SINCE, until=UNTIL))

    def test_calendar_unfolds_and_rejects_date_only_or_unknown_time_zone(self):
        body = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:FOSS long\r\n title\\, India\r\nDTSTART;VALUE=DATE:20351226\r\nEND:VEVENT\r\nEND:VCALENDAR'
        rows = calendar_rows(body)
        self.assertEqual(rows[0]['SUMMARY'], 'FOSS longtitle, India')
        self.assertNotIn('DTSTART', rows[0])

    def test_failed_feed_does_not_stop_other_feeds_or_require_credentials(self):
        def fetch(url):
            if 'gridzae' in url:
                raise RuntimeError('HTTP 503 from event service')
            return [nyc()]
        calendar = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\n' + '\n'.join(k+':'+v.replace('\n', '\\n') for k,v in foss().items()) + '\nEND:VEVENT\nEND:VCALENDAR'
        with patch.dict('os.environ', {}, clear=True):
            rows, errors = collect(since=SINCE, until=UNTIL, fetch=fetch, fetch_text=lambda url: calendar)
        self.assertEqual({row['source'] for row in rows}, {'nyc-parks', 'fossunited'})
        self.assertEqual([error['scope'] for error in errors], ['gridzae'])

    def test_dry_run_combines_and_deduplicates_before_any_write(self):
        from backend.shared.free_events import run
        row = normalize_nyc(nyc(), since=SINCE, until=UNTIL)
        with patch('backend.shared.free_events.collect', return_value=([row], [])), \
             patch('backend.shared.global_events.collect', return_value=([deepcopy(row)], [])), \
             patch('backend.shared.india_events.collect', return_value=([], [])), \
             patch('backend.shared.blr_events.collect', return_value=([], [])), \
             patch('backend.shared.free_events.request_json', side_effect=AssertionError('write')), \
             patch.dict('os.environ', {}, clear=True):
            result = run(dry_run=True, since=SINCE)
        self.assertEqual(result['imported'], 0)
        self.assertEqual(result['listed'], 1)
        self.assertEqual(result['duplicates_hidden'], 1)
