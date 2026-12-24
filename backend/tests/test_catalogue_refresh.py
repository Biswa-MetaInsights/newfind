"""Collector regressions without a database or network access."""
import json
import io
import subprocess
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch
from types import SimpleNamespace

from backend.shared.free_events import collect, _country_events, discovery_region, DISCOVERY_REGIONS

SINCE = datetime(2035, 12, 25, tzinfo=timezone.utc)


def listing(identifier, city='Paris', country='FR'):
    return {'uid': identifier, 'title_fr': 'Concert ' + identifier,
            'canonicalurl': 'https://openagenda.com/test/events/' + identifier,
            'location_countrycode': country, 'location_city': city,
            'location_coordinates': {'lat': 48.85, 'lon': 2.35},
            'status': json.dumps({'id': 1}), 'timings': json.dumps([
                {'begin': '2035-12-26T14:00:00+01:00', 'end': '2035-12-26T16:00:00+01:00'}])}


class CollectorTests(unittest.TestCase):
    def test_region_mapping_is_exclusive_and_unknown_countries_stay_unmapped(self):
        for code, expected in [('BE', 'Europe'), ('GB', 'Europe'), ('CY', 'Europe'),
                               ('AE', 'Middle East'), ('TR', 'Middle East'),
                               ('IN', 'Asia'), ('JP', 'Asia'), ('US', 'USA')]:
            self.assertEqual(discovery_region(code.lower()), expected)
        self.assertIsNone(discovery_region('CA'))
        self.assertIsNone(discovery_region(None))
        all_codes = [code for codes in DISCOVERY_REGIONS.values() for code in codes]
        self.assertEqual(len(all_codes), len(set(all_codes)))

    def test_mixed_case_country_codes_do_not_erase_a_large_country_quota(self):
        grouped = []

        def fetch(url):
            query = parse_qs(urlsplit(url).query)
            if 'group_by' in query:
                grouped.append(query['group_by'][0])
                if query['group_by'][0] == 'location_countrycode':
                    return {'results': [{'location_countrycode': 'FR', 'count': 50000},
                                        {'location_countrycode': 'fr', 'count': 2}]}
                return {'results': [{'location_city': 'Paris'}]}
            return {'results': [], 'data': [], 'meta': {}}

        collect(since=SINCE, fetch=fetch, pages=1)
        self.assertIn('location_city', grouped)

    def test_large_country_allocates_independent_city_quotas(self):
        calls = []

        def fetch(url):
            query = parse_qs(urlsplit(url).query)
            calls.append(query)
            if 'group_by' in query:
                return {'results': [{'location_city': 'Paris'}, {'location_city': "L'Isle"}]}
            city = "L'Isle" if "L''Isle" in query['where'][0] else 'Paris'
            return {'results': [listing(city + str(index), city) for index in range(10)]}

        rows, errors = _country_events('FR', 50000, since=SINCE,
            until=datetime(2036, 6, 1, tzinfo=timezone.utc), quota=4,
            pages=1, fetch=fetch, city_limit=30)
        self.assertEqual(errors, [])
        self.assertEqual([row['location']['city'] for row in rows], ['Paris', 'Paris', "L'Isle", "L'Isle"])
        self.assertIn("lastdate_begin >= date'2035-12-25T00:00:00+00:00'", calls[-1]['where'][0])

    def test_independent_failures_keep_other_countries_and_helsinki(self):
        def fetch(url):
            query = parse_qs(urlsplit(url).query)
            if 'api.hel.fi' in url:
                return {'data': [], 'meta': {}}
            if 'group_by' in query:
                return {'results': [{'location_countrycode': 'BE', 'count': 2},
                                    {'location_countrycode': 'NL', 'count': 2}]}
            where = query['where'][0]
            if "'BE'" in where:
                return {'results': [listing('be', 'Brussels', 'BE')]}
            if "'NL'" in where:
                raise RuntimeError('HTTP 503 from event service')
            return {'results': []}

        rows, errors = collect(since=SINCE, fetch=fetch, pages=1, per_country=4)
        self.assertEqual([row['external_id'] for row in rows], ['be'])
        self.assertEqual(errors, [{'scope': 'NL', 'error': 'HTTP 503 from event service'}])

    def test_discovery_failure_still_checks_other_provider(self):
        called = []

        def fetch(url):
            called.append(url)
            if 'api.hel.fi' in url:
                return {'data': [], 'meta': {}}
            raise RuntimeError('HTTP 503 from event service')

        rows, errors = collect(since=SINCE, fetch=fetch, pages=1)
        self.assertEqual(rows, [])
        self.assertTrue(any('api.hel.fi' in url for url in called))
        self.assertEqual(len(errors), 3)  # Discovery, plus the separate online and border scopes.

    def test_duplicate_provider_ids_across_scopes_are_only_written_once(self):
        def fetch(url):
            query = parse_qs(urlsplit(url).query)
            if 'api.hel.fi' in url:
                return {'data': [], 'meta': {}}
            if 'group_by' in query:
                return {'results': [{'location_countrycode': 'FR', 'count': 1}]}
            return {'results': [listing('same', 'Lille')]}

        rows, errors = collect(since=SINCE, fetch=fetch, pages=1)
        self.assertEqual(errors, [])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['location']['discovery_region'], 'Europe')

    def test_default_cutoff_uses_now_and_never_the_old_launch_date(self):
        queries = []

        def fetch(url):
            queries.append(parse_qs(urlsplit(url).query))
            return {'results': [], 'data': [], 'meta': {}}

        collect(fetch=fetch, pages=1)
        self.assertIn(datetime.now(timezone.utc).date().isoformat(), queries[0]['where'][0])
        self.assertIn('lastdate_begin', queries[0]['where'][0])

    def test_limits_fail_before_network_requests(self):
        for kwargs in [{'workers': 5}, {'pages': 0}, {'per_country': 1001}, {'city_limit': 51}]:
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                collect(fetch=lambda url: self.fail('unexpected network request'), **kwargs)

    def test_dry_run_never_requires_credentials_or_writes(self):
        from backend.shared.free_events import run
        with patch('backend.shared.free_events.collect', return_value=([], [])), \
             patch('backend.shared.global_events.collect', return_value=([], [])), \
             patch.dict('os.environ', {}, clear=True), \
             patch('backend.shared.free_events.request_json', side_effect=AssertionError('unexpected write')):
            result = run(dry_run=True)
        self.assertTrue(result['dry_run'])
        self.assertEqual(result['imported'], 0)

    def test_host_launcher_defaults_to_read_only_docker_exec(self):
        from backend.scripts.refresh_catalogue import main
        result = SimpleNamespace(returncode=0, stdout=b'{"errors":[],"failed":0,"imported":0}')
        with patch('sys.argv', ['refresh_catalogue.py']), \
             patch('backend.scripts.refresh_catalogue.subprocess.run', return_value=result) as run, \
             redirect_stdout(io.StringIO()):
            main()
        command = run.call_args.args[0]
        self.assertIn('--dry-run', command)
        self.assertEqual(command[:7], ['docker', 'compose', '-p', 'newfind', 'exec', '-T', 'event'])
        self.assertIsInstance(run.call_args.kwargs['input'], bytes)
        self.assertEqual(run.call_count, 1)

    def test_host_launcher_requires_verified_backup_before_apply(self):
        from backend.scripts.refresh_catalogue import main
        result = SimpleNamespace(returncode=0, stdout=b'{"errors":[],"failed":0,"imported":1}')
        with patch('sys.argv', ['refresh_catalogue.py', '--apply']), \
             patch('backend.scripts.refresh_catalogue.subprocess.run', return_value=result) as run, \
             redirect_stdout(io.StringIO()):
            main()
        self.assertEqual(run.call_count, 3)
        self.assertTrue(str(run.call_args_list[0].args[0][1]).endswith('database_backup.py'))
        self.assertIn('--verify-latest', run.call_args_list[1].args[0])
        self.assertNotIn('--dry-run', run.call_args_list[2].args[0])

    def test_failed_backup_prevents_any_import(self):
        from backend.scripts.refresh_catalogue import main
        with patch('sys.argv', ['refresh_catalogue.py', '--apply']), \
             patch('backend.scripts.refresh_catalogue.subprocess.run',
                   side_effect=subprocess.CalledProcessError(1, ['backup'])) as run, \
             self.assertRaises(subprocess.CalledProcessError):
            main()
        self.assertEqual(run.call_count, 1)


if __name__ == '__main__':
    unittest.main()
