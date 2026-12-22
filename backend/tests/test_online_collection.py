"""Online discovery must not depend on space left in a country's event quota."""
import unittest
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit

from backend.shared.free_events import collect

SINCE = datetime(2035, 12, 25, tzinfo=timezone.utc)


def listing(identifier, mode):
    return {'uid': identifier, 'title_fr': 'Public event ' + identifier,
            'canonicalurl': 'https://openagenda.com/test/events/' + identifier,
            'location_countrycode': 'FR', 'location_city': 'Paris',
            'location_coordinates': {'lat': 48.85, 'lon': 2.35},
            'status': {'id': 1}, 'attendancemode': {'id': mode},
            'timings': [{'begin': '2035-12-26T10:00:00Z', 'end': '2035-12-26T11:00:00Z'}]}


class OnlineCollectionTests(unittest.TestCase):
    def test_online_survives_full_country_quota_and_is_not_duplicated(self):
        calls = []

        def fetch(url):
            query = parse_qs(urlsplit(url).query)
            if 'group_by' in query:
                return {'results': [{'location_countrycode': 'FR'}]}
            if 'api.hel.fi' in url:
                return {'data': [], 'meta': {}}
            where = query['where'][0]
            calls.append(where)
            if "attendancemode like '%En ligne%'" in where:
                return {'results': [listing('online', 2)]}
            if 'location_department' in where:
                return {'results': []}
            return {'results': [listing('in-person', 1), listing('online', 2)]}

        events, errors = collect(since=SINCE, per_country=1, pages=1, fetch=fetch)
        self.assertEqual(errors, [])
        self.assertEqual(sorted((e['external_id'], e['event_type']) for e in events),
                         [('in-person', 'In-Person'), ('online', 'Online')])
        online = [where for where in calls if 'attendancemode' in where]
        self.assertEqual(len(online), 1)
        self.assertIn('location_countrycode in (', online[0])

    def test_bad_online_mode_and_source_failure_do_not_hide_country_events(self):
        for fail in (False, True):
            def fetch(url):
                query = parse_qs(urlsplit(url).query)
                if 'group_by' in query:
                    return {'results': [{'location_countrycode': 'FR'}]}
                if 'api.hel.fi' in url:
                    return {'data': [], 'meta': {}}
                where = query['where'][0]
                if "attendancemode like '%En ligne%'" in where:
                    if fail:
                        raise RuntimeError('HTTP 503 from event service')
                    return {'results': [listing('mislabeled', 1)]}
                if 'location_department' in where:
                    return {'results': []}
                return {'results': [listing('physical', 1)]}

            events, errors = collect(since=SINCE, per_country=1, pages=1, fetch=fetch)
            self.assertEqual([e['external_id'] for e in events], ['physical'])
            self.assertEqual(len(errors), int(fail))
            if fail:
                self.assertEqual(errors[0]['scope'], 'Online')


if __name__ == '__main__':
    unittest.main()
