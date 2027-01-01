"""Free public event feeds outside Europe. Facts and source links, no keys.

NYC Parks: https://www.nyc.gov/opendata/get-started/FAQs
Gridzae publishes its JSON feed under 'Use the data': https://gridzae.com/about
Images are not copied. Missing venue coordinates and event hours are not guessed.
"""
import math
import re
from datetime import datetime, timezone
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

from backend.shared.free_events import (deduplicate, discovery_region, instant,
                                       payload, request_json, safe_provider_url, text)

NYC_API = 'https://data.cityofnewyork.us/resource/w3wp-dpdi.json'
NYC_DATA = 'https://data.cityofnewyork.us/City-Government/NYC-Parks-Public-Events-Upcoming-14-Days/w3wp-dpdi'
GRIDZAE_API = 'https://gridzae.com/events.json'
FOSS_API = 'https://fossunited.org/api/method/fossunited.api.chapter.upcoming_events_ics'
# Verified venue points from OSM object lookup (2027-01-01), not city centres.
# Keep this small registry as a persistent cache; unresolved venues stay excluded.
FOSS_OSM_VENUES = {
    ('relation', '10561893'): (13.0111910, 74.7960578),  # NIT Karnataka, Surathkal
    ('node', '12715217654'): (28.6150618, 77.3654257),  # Essentia.dev, Noida
}
EMIRATES = {'dubai': 'Dubai', 'abu-dhabi': 'Abu Dhabi', 'sharjah': 'Sharjah',
            'ajman': 'Ajman', 'ras-al-khaimah': 'Ras Al Khaimah',
            'fujairah': 'Fujairah', 'umm-al-quwain': 'Umm Al Quwain'}


def point(latitude, longitude, bounds):
    try:
        latitude, longitude = float(latitude), float(longitude)
    except (TypeError, ValueError):
        return None
    south, north, west, east = bounds
    if not (math.isfinite(latitude) and math.isfinite(longitude)
            and south <= latitude <= north and west <= longitude <= east):
        return None
    return {'latitude': latitude, 'longitude': longitude}


def nyc_time(value):
    """The NYC dataset publishes floating New York local times, not UTC."""
    if not isinstance(value, str) or 'T' not in value:
        return None
    try:
        value = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError:
        return None
    if value.tzinfo:
        return value.astimezone(timezone.utc)
    zone = ZoneInfo('America/New_York')
    local = value.replace(tzinfo=zone)
    # Reject ambiguous and nonexistent DST hours instead of selecting a fold.
    if (local.utcoffset() != local.replace(fold=1).utcoffset()
            or local.astimezone(timezone.utc).astimezone(zone).replace(tzinfo=None) != value):
        return None
    return local.astimezone(timezone.utc)


def normalize_nyc(raw, *, since, until):
    start, end = nyc_time(raw.get('starttime')), nyc_time(raw.get('endtime'))
    if not start or not end or start < since or start >= until:
        return None
    parts = str(raw.get('coordinates') or '').split(',')
    coords = point(*parts, (40.4, 41.0, -74.3, -73.6)) if len(parts) == 2 else None
    if not coords or not str(raw.get('guid') or '').isdigit():
        return None
    link = raw.get('link')
    url = link.get('url') if isinstance(link, dict) else None
    if isinstance(url, str) and url.startswith('http://'):
        url = urlsplit(url)._replace(scheme='https').geturl()
    location = {**coords, 'city': 'New York', 'country': 'US',
                'venue': text(raw.get('location') or raw.get('parknames')),
                'discovery_region': 'USA', 'source_price': None, 'price_known': False}
    description = '\n\n'.join(filter(None, [text(raw.get('description')),
        'Source: NYC Parks / NYC Open Data (dataset w3wp-dpdi). ' + NYC_DATA,
        'Reformatted for NewFind. Event times are shown in America/New_York. '
        'Check the original listing for admission and registration details.']))
    result = payload('nyc-parks', raw.get('guid'), raw.get('title'), start, end,
        location, url, description, zone='America/New_York',
        organization='New York City Department of Parks and Recreation',
        tags=[part.strip() for part in str(raw.get('categories') or '').split('|') if part.strip()])
    if result:
        result['currency'] = 'USD'
    return result


def normalize_gridzae(raw, *, since, until):
    start, end = instant(raw.get('start')), instant(raw.get('end'))
    if not start or not end or start < since or start >= until:
        return None
    if raw.get('status') not in ('scheduled', 'cancelled'):
        return None
    mode = raw.get('format')
    if mode not in ('in-person', 'online', 'hybrid'):
        return None
    venue = raw.get('venue') if isinstance(raw.get('venue'), dict) else {}
    city = EMIRATES.get(raw.get('emirate'))
    coords = point(venue.get('lat'), venue.get('lng'), (22.5, 26.5, 51, 57))
    if mode == 'online':
        coords, city = {'latitude': 0, 'longitude': 0}, 'Online'
    if not coords or not city:
        return None
    url = raw.get('page')
    identifier = urlsplit(url).path.rsplit('/', 1)[-1] if isinstance(url, str) else None
    price = raw.get('price') if isinstance(raw.get('price'), dict) else {}
    admission = None
    if price.get('type') == 'free':
        admission = {'min': 0, 'max': 0, 'currency': 'AED', 'from': False, 'type': 'free'}
    elif (price.get('type') == 'paid' and type(price.get('amount')) in (int, float)
          and math.isfinite(price['amount']) and price['amount'] > 0
          and isinstance(price.get('currency'), str) and re.fullmatch('[A-Z]{3}', price['currency'])):
        admission = {'min': price['amount'], 'max': price['amount'], 'currency': price['currency'],
                     'from': False, 'type': 'fixed'}
    location = {**coords, 'city': city, 'country': 'AE', 'venue': text(venue.get('name')),
                'address': text(venue.get('address')), 'discovery_region': 'Middle East',
                'source_price': admission, 'price_known': admission is not None}
    title = text(raw.get('title'))
    description = '\n\n'.join([title,
        'Source: Gridzae — https://gridzae.com/about . Reformatted event facts for NewFind.',
        'See the original Gridzae listing for the organiser registration link, prices and updates.'])
    result = payload('gridzae', identifier, title, start, end, location, url, description,
                     zone='Asia/Dubai', organization=raw.get('organizer'), tags=('Technology',))
    if result:
        result.update(currency=admission['currency'] if admission else 'AED', status='cancelled' if raw['status'] == 'cancelled' else 'published',
                      event_type={'in-person': 'In-Person', 'online': 'Online', 'hybrid': 'Hybrid'}[mode])
    return result


def calendar_rows(body):
    """Read the source's UTC VEVENT subset; unsupported date forms are skipped."""
    if not isinstance(body, str) or not body.startswith('BEGIN:VCALENDAR'):
        raise ValueError('Unexpected public calendar format')
    rows, current = [], None
    body = re.sub(r'\r?\n[ \t]', '', body)
    for line in body.splitlines():
        if line == 'BEGIN:VEVENT':
            current = {}
        elif line == 'END:VEVENT' and current is not None:
            rows.append(current)
            current = None
        elif current is not None:
            field, separator, value = line.partition(':')
            # Do not silently drop TZID or VALUE=DATE and then invent a time.
            if separator and (';' not in field or not field.startswith(('DTSTART', 'DTEND'))):
                current[field.split(';', 1)[0]] = re.sub(r'\\([nN,;\\])',
                    lambda match: '\n' if match[1].lower() == 'n' else match[1], value)
    return rows


def normalize_foss(raw, *, since, until):
    def utc(field):
        value = raw.get(field, '')
        if not re.fullmatch(r'\d{8}T\d{6}Z', value):
            return None
        try:
            return datetime.strptime(value, '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    start, end = utc('DTSTART'), utc('DTEND')
    url = raw.get('URL')
    if (not start or not end or start < since or start >= until
            or not safe_provider_url('fossunited', url)
            or raw.get('STATUS', 'CONFIRMED') not in ('CONFIRMED', 'CANCELLED')):
        return None
    path = urlsplit(url).path.strip('/').split('/')
    if len(path) < 3 or path[0] != 'c':
        return None
    location_text = raw.get('LOCATION', '')
    online = 'online' in raw.get('CATEGORIES', '').lower().split(',')
    coords = None
    # Accept published points or an explicitly verified OSM venue object.
    # Never substitute a city centre for an unresolved venue.
    match = re.search(r'https://osmapp\.org/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\b', location_text)
    if match:
        coords = point(match[1], match[2], (6, 38, 68, 98))
    osm_venue = re.search(r'https://(?:osmapp\.org|(?:www\.)?openstreetmap\.org)/(node|way|relation)/(\d+)(?=$|[\s?#])', location_text)
    if not coords and osm_venue:
        venue_point = FOSS_OSM_VENUES.get((osm_venue[1], osm_venue[2]))
        if venue_point:
            coords = point(*venue_point, (6, 38, 68, 98))
    if online:
        coords = {'latitude': 0, 'longitude': 0}
    if not coords:
        return None
    location = {**coords, 'city': 'Online' if online else path[1].replace('-', ' ').title(),
                'country': 'IN', 'venue': text(location_text.split('\n')[0]),
                'discovery_region': 'Asia', 'source_price': None, 'price_known': False}
    title = text(raw.get('SUMMARY'))
    description = title + '\n\nSource: FOSS United public event calendar — https://docs.fossunited.org/rss/ . '
    description += 'Reformatted event facts for NewFind. Check the original event page for tickets and updates.'
    if match or (osm_venue and coords and not online):
        description += '\n\nVenue map point: OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright .'
    result = payload('fossunited', raw.get('UID'), title, start, end, location, url, description,
                     zone='Asia/Kolkata', organization='FOSS United', tags=('Technology',))
    if result:
        result.update(currency='INR', event_type='Online' if online else 'In-Person',
                      status='cancelled' if raw.get('STATUS') == 'CANCELLED' else 'published')
    return result


def collect(*, since, until, quota=300, fetch=None, fetch_text=None):
    """One bounded request per feed. A failed source never removes stored rows."""
    if not 1 <= quota <= 1000:
        raise ValueError('Feed quota is outside supported bounds')
    fetch = fetch or request_json
    fetch_text = fetch_text or (lambda url: request_json(url, as_text=True, headers={'Accept': 'text/calendar'}))
    local = since.astimezone(ZoneInfo('America/New_York')).replace(tzinfo=None).isoformat(timespec='seconds')
    nyc_url = NYC_API + '?' + urlencode({'$where': "starttime >= '" + local + "'",
                                        '$order': 'starttime,guid', '$limit': 1000})
    events, errors = [], []
    for source, url, normalize, key in [('nyc-parks', nyc_url, normalize_nyc, None),
                                       ('gridzae', GRIDZAE_API, normalize_gridzae, 'events')]:
        try:
            body = fetch(url)
            rows = body.get(key) if key and isinstance(body, dict) else body
            if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
                raise ValueError('Unexpected public event feed format')
            accepted = 0
            for raw in rows:
                try:
                    event = normalize(raw, since=since, until=until)
                except (TypeError, ValueError, AttributeError):
                    event = None
                if event:
                    event['location']['discovery_region'] = discovery_region(event['location']['country'])
                    events.append(event)
                    accepted += 1
                if accepted >= quota:
                    break
        except (RuntimeError, ValueError, TypeError) as error:
            errors.append({'scope': source, 'error': str(error)})
    try:
        rows = calendar_rows(fetch_text(FOSS_API))
        accepted = 0
        for raw in rows[:1000]:
            event = normalize_foss(raw, since=since, until=until)
            if event:
                events.append(event)
                accepted += 1
            if accepted >= quota:
                break
    except (RuntimeError, ValueError, TypeError) as error:
        errors.append({'scope': 'fossunited', 'error': str(error)})
    return deduplicate(events), errors
