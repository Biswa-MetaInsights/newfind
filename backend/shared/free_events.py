"""Free, attributed event listings. No provider keys, AI calls or paid APIs.

OpenAgenda's public Opendatasoft export carries an Etalab Open Licence; Helsinki
Linked Events carries CC BY 4.0. Only published provider facts are imported.
Each recurring OpenAgenda listing represents its next actual session, never the
span between its first and last session. Existing native events are untouched.
The runner adds the bounded public feeds in global_events.py after Europe.
"""
import gzip
import html
import json
import logging
import math
import os
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import NAMESPACE_URL, uuid5
from zoneinfo import ZoneInfo
from backend.shared.source_price import parse_conditions, structured_price

LOG = logging.getLogger(__name__)
OA_DATASET = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda'
HELSINKI_API = 'https://api.hel.fi/linkedevents/v1/event/'
OPEN_LICENCE = 'https://www.etalab.gouv.fr/wp-content/uploads/2014/05/Licence_Ouverte.pdf'
CC_BY = 'https://creativecommons.org/licenses/by/4.0/'
LAUNCH = datetime(2026, 12, 25, tzinfo=ZoneInfo('Europe/Brussels'))
COUNTRIES = {
    'BE': 'Europe/Brussels', 'NL': 'Europe/Amsterdam', 'LU': 'Europe/Luxembourg',
    'FR': 'Europe/Paris', 'DE': 'Europe/Berlin', 'CH': 'Europe/Zurich',
    'GB': 'Europe/London', 'IE': 'Europe/Dublin', 'AT': 'Europe/Vienna',
    'IT': 'Europe/Rome', 'ES': 'Europe/Madrid', 'PT': 'Europe/Lisbon',
    'HU': 'Europe/Budapest', 'SE': 'Europe/Stockholm', 'FI': 'Europe/Helsinki',
    'DK': 'Europe/Copenhagen', 'NO': 'Europe/Oslo', 'PL': 'Europe/Warsaw',
    'CZ': 'Europe/Prague', 'SK': 'Europe/Bratislava', 'SI': 'Europe/Ljubljana',
    'HR': 'Europe/Zagreb', 'GR': 'Europe/Athens', 'RO': 'Europe/Bucharest',
    'BG': 'Europe/Sofia', 'EE': 'Europe/Tallinn', 'LV': 'Europe/Riga',
    'LT': 'Europe/Vilnius', 'IS': 'Atlantic/Reykjavik', 'MT': 'Europe/Malta',
    'CY': 'Asia/Nicosia', 'RS': 'Europe/Belgrade', 'AL': 'Europe/Tirane',
    'BA': 'Europe/Sarajevo', 'ME': 'Europe/Podgorica', 'MK': 'Europe/Skopje',
    'MC': 'Europe/Monaco', 'AD': 'Europe/Andorra', 'SM': 'Europe/San_Marino',
}
# Product discovery regions are explicit, mutually exclusive country groups.
# Other regions can be classified before their licensed source adapters launch.
DISCOVERY_REGIONS = {
    'Europe': frozenset(COUNTRIES),
    'Middle East': frozenset({'AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB',
                             'IL', 'PS', 'IQ', 'IR', 'SY', 'YE', 'TR'}),
    'Asia': frozenset({'IN', 'PK', 'BD', 'LK', 'NP', 'BT', 'MV', 'AF', 'CN',
                      'JP', 'KR', 'KP', 'TW', 'HK', 'MO', 'MN', 'SG', 'MY',
                      'ID', 'TH', 'VN', 'PH', 'KH', 'LA', 'MM', 'BN', 'TL',
                      'KZ', 'UZ', 'KG', 'TJ', 'TM', 'AM', 'AZ', 'GE'}),
    'USA': frozenset({'US'}),
}


def discovery_region(country):
    code = str(country or '').strip().upper()
    return next((region for region, codes in DISCOVERY_REGIONS.items() if code in codes), None)


PROVIDER_DOMAINS = {
    'nyc-parks': frozenset({'nycgovparks.org', 'nycparks.gov'}),
    'gridzae': frozenset({'gridzae.com'}),
    'fossunited': frozenset({'fossunited.org'}),
    'techsnap': frozenset({'techsnap.in'}),
    'blr-today': frozenset({'bookmyshow.com', 'district.in', 'total-environment.com', 'urbanaut.app',
        'iiwc.in', 'highape.com', 'allevents.in', 'bangaloreinternationalcentre.org', 'sofarsounds.com',
        'skillboxes.com', 'sabhablr.in', 'offlyn.life', 'puttingscene.com', 'docs.google.com',
        'bangaloreastronomyclub.com', 'gully.tours', 'attagalatta.com'}),
    'openagenda': frozenset({'openagenda.com'}),
    'helsinki': frozenset({'tapahtumat.hel.fi', 'hel.fi', 'helsinki.fi',
                          'helmet.fi', 'myhelsinki.fi', 'lippu.fi', 'tiketti.fi',
                          'helsinginkaupunginmuseo.fi'}),
}


def safe_provider_url(source, value):
    if not isinstance(value, str):
        return None
    try:
        url = urlsplit(value)
        host = (url.hostname or '').lower()
        if url.scheme != 'https' or url.username or url.password or url.port not in (None, 443):
            return None
        if any(host == domain or host.endswith('.' + domain)
               for domain in PROVIDER_DOMAINS.get(source, ())):
            return value
    except ValueError:
        pass
    return None


class _Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.hidden += 1
        if tag in ('p', 'br', 'li', 'div'):
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def text(value):
    parser = _Text()
    parser.feed(str(value or ''))
    return '\n'.join(' '.join(line.split()) for line in html.unescape(''.join(parser.parts)).splitlines()
                     if line.strip())


def localized(value):
    if isinstance(value, dict):
        return next((str(value[k]) for k in ('en', 'fr', 'nl', 'fi', 'sv', 'de') if value.get(k)), '')
    return str(value or '')


def decoded(value, fallback):
    if isinstance(value, str):
        try:
            return json.loads(value)
        except (ValueError, TypeError):
            return fallback
    return value if isinstance(value, type(fallback)) else fallback


def instant(value):
    """Reject absent/date-only/naive times rather than inventing event hours."""
    if not isinstance(value, str) or 'T' not in value:
        return None
    try:
        result = datetime.fromisoformat(value.replace('Z', '+00:00'))
        return result.astimezone(timezone.utc) if result.tzinfo else None
    except ValueError:
        return None


def coordinates(lat, lng):
    try:
        lat, lng = float(lat), float(lng)
        if math.isfinite(lat) and math.isfinite(lng) and 34 <= lat <= 72 and -31 <= lng <= 45:
            return {'latitude': lat, 'longitude': lng}
    except (ValueError, TypeError):
        pass
    return None


def category(title, tags):
    from backend.shared.event_categories import imported_topic

    topic = imported_topic(title, tags)
    if topic:
        return topic
    value = (' '.join([title, *tags])).casefold()
    for words, label in [
        (('concert', 'music', 'musique', 'jazz', 'rock'), 'Creative'),
        (('sport', 'running', 'football', 'yoga'), 'Sports'),
        (('technolog', 'coding', 'digital', 'numérique'), 'Technology'),
        (('business', 'entreprene', 'networking'), 'Business'),
        (('exposition', 'museum', 'musée', 'art', 'theatre', 'théâtre'), 'Arts & Culture'),
        (('food', 'cuisine', 'gastronom'), 'Food & Drink'),
    ]:
        if any(word in value for word in words):
            return label
    return 'Other'


def payload(source, identifier, title, start, end, location, url, description,
            *, zone, organization='', language='English', tags=(), image=None):
    title = text(title)
    if not identifier or len(title) < 5 or not safe_provider_url(source, url):
        return None
    if not start or not end or end <= start:
        return None
    # Cards and event details read location.name; feeds may call it venue.
    location = dict(location)
    if not text(location.get('name')) and text(location.get('venue')):
        location['name'] = text(location['venue'])
    return {
        'organizer_id': str(uuid5(NAMESPACE_URL, 'https://newfind.events/sources/' + source)),
        'title': title[:200], 'description': description[:20000],
        'category': category(title, tags), 'event_type': 'In-Person',
        'location': location, 'tags': list(tags)[:25], 'language': language,
        'event_website': url, 'start_date': start.isoformat(), 'end_date': end.isoformat(),
        'capacity': 0, 'price': 0, 'currency': 'EUR', 'status': 'published',
        'source': source, 'external_id': str(identifier)[:255], 'image_url': image,
        'timezone': zone, 'organization_name': text(organization)[:120], 'visibility': 'public',
    }


def normalize_openagenda(raw, *, since=LAUNCH, until=None):
    country = str(raw.get('location_countrycode') or '').upper()
    if country not in COUNTRIES:
        return None
    coord = raw.get('location_coordinates') or {}
    geo = coordinates(coord.get('lat'), coord.get('lon'))
    if not geo:
        return None
    status = decoded(raw.get('status'), {})
    status_id = status.get('id')
    # OpenAgenda statuses: 1 scheduled, 2 rescheduled, 3 moved, 4 cancelled.
    if status_id not in (1, 2, 3, 4):
        return None
    cutoff = since.astimezone(timezone.utc)
    timings = decoded(raw.get('timings'), [])
    valid = []
    for timing in timings:
        if not isinstance(timing, dict):
            continue
        start, end = instant(timing.get('begin')), instant(timing.get('end'))
        if start and end and start >= cutoff and end > start and (until is None or start < until):
            valid.append((start, end))
    if not valid:
        return None
    start, end = min(valid)
    tags = raw.get('keywords_fr') or []
    tags = [text(tag)[:80] for tag in tags if isinstance(tag, str)] if isinstance(tags, list) else []
    attribution = 'Source: OpenAgenda / ' + text(raw.get('originagenda_title') or 'public agenda')
    attribution += '\nLicence: Etalab Open Licence. ' + OPEN_LICENCE
    attribution += '\nOriginal listing: ' + str(raw.get('canonicalurl') or '')
    if raw.get('updatedat'):
        attribution += '\nSource updated: ' + str(raw['updatedat'])
    if raw.get('imagecredits'):
        attribution += '\nImage credit: ' + text(raw['imagecredits'])
    body = text(raw.get('longdescription_fr') or raw.get('description_fr'))[:16500]
    conditions = text(raw.get('conditions_fr'))[:1200]
    description = '\n\n'.join(part for part in [body, conditions,
        'This listing shows the next published session. Check the original listing for further dates, admission and availability.',
        attribution] if part)
    location = {**geo, 'name': text(raw.get('location_name') or raw.get('location_city')),
                'city': text(raw.get('location_city')), 'country': country,
                'address': text(raw.get('location_address')), 'price_known': False,
                'source_license': OPEN_LICENCE, 'source_updated_at': raw.get('updatedat')}
    admission = (structured_price(raw['offersAggregate']) if 'offersAggregate' in raw
                 else parse_conditions(conditions, country))
    location.update(source_price=admission, price_known=admission is not None)
    image = raw.get('image')
    if not isinstance(image, str) or not image.startswith('https://img.openagenda.com/'):
        image = None
    result = payload('openagenda', raw.get('uid'), raw.get('title_fr'), start, end,
                     location, raw.get('canonicalurl'), description, zone=COUNTRIES[country],
                     organization=raw.get('originagenda_title'), language='French', tags=tags, image=image)
    if result and status_id == 4:
        result['status'] = 'cancelled'
    if result:
        attendance = decoded(raw.get('attendancemode'), {})
        result['event_type'] = {1: 'In-Person', 2: 'Online', 3: 'Hybrid'}.get(attendance.get('id', 1), 'In-Person')
    return result


def normalize_helsinki(raw, *, since=LAUNCH, until=None):
    if raw.get('deleted') or raw.get('super_event_type'):
        return None
    if raw.get('event_status') not in ('EventScheduled', 'EventRescheduled', 'EventCancelled'):
        return None
    start, end = instant(raw.get('start_time')), instant(raw.get('end_time'))
    if not start or not end or start < since or end <= start or (until is not None and start >= until):
        return None
    place = raw.get('location') or {}
    position = (place.get('position') or {}).get('coordinates') or []
    geo = coordinates(position[1], position[0]) if len(position) >= 2 else None
    if not geo:
        return None
    urls = raw.get('info_url') or {}
    url = next((safe_provider_url('helsinki', urls.get(lang)) for lang in ('en', 'fi', 'sv')
                if safe_provider_url('helsinki', urls.get(lang))), None)
    if not url:
        return None
    image, credit = None, ''
    for entry in raw.get('images') or []:
        if entry.get('license') in ('cc_by', 'cc0', 'event_only') and entry.get('url', '').startswith('https://'):
            # Images are used only on the event's own card/detail page.
            image = entry['url']
            credit = 'Image: ' + text(entry.get('photographer_name') or entry.get('publisher') or 'City of Helsinki')
            credit += ' (' + entry['license'] + ')'
            break
    description = '\n\n'.join(part for part in [text(localized(raw.get('description')))[:16500],
        'Check the original listing for admission and availability.',
        'Source: City of Helsinki Linked Events (' + str(raw.get('data_source') or 'Helsinki') + ').',
        'Licence: CC BY 4.0. ' + CC_BY, 'Original listing: ' + url,
        'Source updated: ' + str(raw.get('last_modified_time') or ''), credit] if part)
    location = {**geo, 'name': text(localized(place.get('name'))),
                'address': text(localized(place.get('street_address'))),
                'city': text(localized(place.get('address_locality'))) or 'Helsinki',
                'country': 'FI', 'price_known': False, 'source_license': CC_BY}
    names = raw.get('name') or {}
    result = payload('helsinki', raw.get('id'), localized(names), start, end, location, url,
                     description, zone='Europe/Helsinki', organization=localized(raw.get('provider')),
                     language='English' if names.get('en') else 'Finnish', image=image)
    if result and raw.get('event_status') == 'EventCancelled':
        result['status'] = 'cancelled'
    return result


def request_json(url, *, data=None, headers=None, attempts=3, timeout=30, as_text=False):
    """Bounded responses/retries; never relay internal credentials in errors."""
    request = Request(url, data=None if data is None else json.dumps(data).encode(), headers={
        'Accept': 'application/json', 'Accept-Encoding': 'gzip',
        'User-Agent': 'NewFind/1.0 (+https://www.newfind.events)', **(headers or {})})
    for attempt in range(attempts):
        try:
            with urlopen(request, timeout=timeout) as response:
                body = response.read(16 * 1024 * 1024 + 1)
                if len(body) > 16 * 1024 * 1024:
                    raise ValueError('Provider response too large')
                if body[:2] == b'\x1f\x8b':
                    body = gzip.decompress(body)
                if len(body) > 32 * 1024 * 1024:
                    raise ValueError('Provider response too large')
                return body.decode('utf-8-sig') if as_text else json.loads(body)
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt + 1 == attempts:
                raise RuntimeError(f'HTTP {error.code} from event service') from None
            retry = error.headers.get('Retry-After', '2')
            time.sleep(min(int(retry) if retry.isdigit() else 2, 15))
        except (URLError, TimeoutError, ValueError, OSError):
            if attempt + 1 == attempts:
                raise RuntimeError('Event service request failed') from None
            time.sleep(2)


def fingerprint(title, location, start):
    """What makes two provider listings the same real event, or None if unplaced."""
    try:
        return (' '.join(title.casefold().split()), location.get('country'),
                round(float(location['latitude']), 4), round(float(location['longitude']), 4), start)
    except (KeyError, TypeError, ValueError, AttributeError):
        return None


def deduplicate(events):
    """Hide equivalent syndicated listings while retaining their source history.

    Distinct provider IDs alone do not identify distinct real events. Only an
    exact title/venue-coordinate/session match is hidden; different sessions or
    venues remain separate. A stable ID ordering keeps the primary consistent.
    """
    seen = set()
    for event in sorted(events, key=lambda e: (e['source'], e['external_id'])):
        if event['status'] != 'published':
            continue
        key = fingerprint(event['title'], event['location'], event['start_date'])
        event['visibility'] = 'unlisted' if key in seen else 'public'
        seen.add(key)
    return events


def _scope_events(scope, expression, *, since, until, quota, pages, fetch, event_type=None):
    events, errors, seen = [], [], set()
    bounds = "lastdate_begin >= date'" + since.isoformat() + "'"
    for page in range(pages):
        params = {'where': bounds + ' AND ' + expression, 'limit': 50,
                  'offset': page * 50, 'order_by': 'lastdate_begin, uid'}
        try:
            body = fetch(OA_DATASET + '/records?' + urlencode(params))
        except RuntimeError as error:
            errors.append({'scope': scope, 'error': str(error)})
            break
        rows = body.get('results', [])
        for raw in rows:
            try:
                event = normalize_openagenda(raw, since=since, until=until)
            except (TypeError, ValueError, AttributeError):
                event = None
            if event and event_type and event['event_type'] != event_type:
                continue
            if event and event['external_id'] not in seen:
                seen.add(event['external_id'])
                events.append(event)
            if len(events) >= quota:
                break
        if len(events) >= quota or len(rows) < 50:
            break
    return events, errors


def _country_events(code, count, *, since, until, quota, pages, fetch, city_limit):
    # Large catalogues need separate city requests: a busy city must not exhaust
    # the country's quota before the other cities have even been queried.
    expression = "location_countrycode = '" + code + "'"
    if count <= quota:
        return _scope_events(code, expression, since=since, until=until,
                             quota=quota, pages=pages, fetch=fetch)
    params = {'select': 'location_city, count(*) as count', 'group_by': 'location_city',
              'where': "lastdate_begin >= date'" + since.isoformat() + "' AND " + expression,
              'order_by': 'count desc, location_city', 'limit': city_limit}
    try:
        body = fetch(OA_DATASET + '/records?' + urlencode(params))
    except RuntimeError as error:
        return [], [{'scope': code + '-cities', 'error': str(error)}]
    cities = [row['location_city'] for row in body.get('results', [])
              if isinstance(row.get('location_city'), str) and row['location_city'].strip()]
    if not cities:
        return _scope_events(code, expression, since=since, until=until,
                             quota=quota, pages=pages, fetch=fetch)
    city_quota = max(1, math.ceil(quota / len(cities)))
    events, errors = [], []
    for city in cities:
        # Names originate in provider data, but still need escaping in ODSQL.
        escaped = city.replace("'", "''")
        rows, failures = _scope_events(code + '/' + city,
            expression + " AND location_city = '" + escaped + "'",
            since=since, until=until, quota=city_quota, pages=pages, fetch=fetch)
        events.extend(rows)
        errors.extend(failures)
    return events[:quota], errors


def collect(*, since=None, per_country=300, fetch=None, pages=10,
            workers=4, city_limit=12):
    """Bounded parallel collection with independent country and city quotas."""
    if not 1 <= per_country <= 1000 or not 1 <= pages <= 20 or not 1 <= workers <= 4 or not 1 <= city_limit <= 50:
        raise ValueError('Catalogue limits are outside their supported bounds')
    now = datetime.now(timezone.utc)
    fetch = fetch or (lambda url: request_json(url, attempts=2, timeout=20))
    since = max(since or now, now)
    until = since + timedelta(days=180)
    bounds = "lastdate_begin >= date'" + since.isoformat() + "'"
    try:
        counts = fetch(OA_DATASET + '/records?' + urlencode({
            'select': 'location_countrycode, count(*) as count', 'group_by': 'location_countrycode',
            'where': bounds, 'limit': 100}))
        available = Counter()
        for row in counts.get('results', []):
            code = str(row.get('location_countrycode') or '').upper()
            available[code] += int(row.get('count') or 0)
        discovery_errors = []
    except RuntimeError as error:
        available, discovery_errors = {}, [{'scope': 'OpenAgenda-countries', 'error': str(error)}]

    def country(code):
        return _country_events(code, available[code], since=since, until=until,
            quota=per_country, pages=pages, fetch=fetch, city_limit=city_limit)

    events, errors = [], list(discovery_errors)
    # At most four IO requests are in flight; this stays small on the shared host.
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for rows, failures in pool.map(country, [code for code in COUNTRIES if code in available]):
            events.extend(rows)
            errors.extend(failures)

    # Country and city quotas can fill before any online listing is reached, so
    # query the provider's attendance label separately. Normalization still
    # decides the mode; a listing that is not really online is not taken here.
    countries = ','.join("'" + code + "'" for code in COUNTRIES)
    rows, failures = _scope_events('Online',
        "attendancemode like '%En ligne%' AND location_countrycode in (" + countries + ')',
        since=since, until=until, quota=per_country, pages=pages, fetch=fetch, event_type='Online')
    events.extend(rows)
    errors.extend(failures)
    # Explicit border scope remains useful independently of country-wide quotas.
    rows, failures = _scope_events('FR-border',
        "location_countrycode = 'FR' AND location_department = 'Nord'",
        since=since, until=until, quota=min(100, per_country), pages=pages, fetch=fetch)
    events.extend(rows)
    errors.extend(failures)
    seen = {(event['source'], event['external_id']) for event in events}
    accepted = 0
    for page in range(1, pages + 1):
        params = {'start': since.date().isoformat(), 'end': until.date().isoformat(),
                  'page': page, 'page_size': 50, 'sort': 'start_time', 'include': 'location',
                  'super_event_type': 'none'}
        try:
            body = fetch(HELSINKI_API + '?' + urlencode(params))
        except RuntimeError as error:
            errors.append({'scope': 'FI-Helsinki', 'error': str(error)})
            break
        for raw in body.get('data', []):
            try:
                event = normalize_helsinki(raw, since=since, until=until)
            except (TypeError, ValueError, AttributeError):
                event = None
            if event and ('helsinki', event['external_id']) not in seen:
                seen.add(('helsinki', event['external_id']))
                events.append(event)
                accepted += 1
            if accepted >= per_country:
                break
        if accepted >= per_country or not body.get('meta', {}).get('next'):
            break
    unique = {}
    for event in events:
        unique.setdefault((event['source'], event['external_id']), event)
        event['location']['discovery_region'] = discovery_region(event['location']['country'])
    return deduplicate(list(unique.values())), errors


def run(*, dry_run=False, since=None, per_country=300):
    from backend.shared.global_events import collect as collect_global
    since = max(since or datetime.now(timezone.utc), datetime.now(timezone.utc))
    events, errors = collect(since=since, per_country=per_country)
    extra, failures = collect_global(since=since, until=since + timedelta(days=180), quota=per_country)
    from backend.shared.india_events import collect as collect_india
    india, india_errors = collect_india(since=since, until=since + timedelta(days=180), quota=per_country)
    from backend.shared.blr_events import collect as collect_blr
    blr, blr_errors = collect_blr(since=since, until=since + timedelta(days=180), quota=per_country)
    extra.extend(blr)
    failures.extend(blr_errors)
    extra.extend(india)
    failures.extend(india_errors)
    events = deduplicate(events + extra)
    errors.extend(failures)
    summary = {'providers': dict(Counter(e['source'] for e in events)),
               'countries': dict(Counter(e['location']['country'] for e in events)),
               'cities': dict(Counter(e['location']['country'] + '/' + e['location']['city'] for e in events)),
               'regions': dict(Counter(e['location']['discovery_region'] for e in events)),
               'fetched_valid': len(events), 'imported': 0, 'failed': 0, 'errors': errors,
               'listed': sum(e['visibility'] == 'public' and e['status'] == 'published' for e in events),
               'duplicates_hidden': sum(e['visibility'] == 'unlisted' for e in events),
               'dry_run': dry_run, 'since': max(since or datetime.now(timezone.utc), datetime.now(timezone.utc)).isoformat()}
    if not dry_run:
        key = os.environ.get('INTERNAL_API_KEY', '')
        if not key:
            raise RuntimeError('Private ingestion credential is missing')
        url = 'http://127.0.0.1:' + os.environ.get('APP_PORT', '8003') + '/events/ingest'
        for event in events:
            try:
                request_json(url, data=event, headers={'Content-Type': 'application/json', 'X-Internal-Key': key})
                summary['imported'] += 1
            except RuntimeError:
                summary['failed'] += 1
        # This run's rows can duplicate ones an earlier run stored, so compare
        # the whole stored catalogue, not only this batch.
        try:
            summary['stored_duplicates'] = request_json(url + '/deduplicate', data={},
                headers={'Content-Type': 'application/json', 'X-Internal-Key': key})
        except RuntimeError as error:
            errors.append({'scope': 'stored-duplicates', 'error': str(error)})
    return summary


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--per-country', type=int, default=300, choices=range(1, 1001), metavar='1..1000')
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format='%(message)s')
    print(json.dumps(run(dry_run=args.dry_run, per_country=args.per_country)), flush=True)
