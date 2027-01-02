"""BLR.Today's ODbL database: attributed Music and Travel event facts only.

https://github.com/blr-today/dataset — individual contents under DbCL.
No photos, descriptions, recordings or third-party ticket pages are fetched.
The adapted subset is openly downloadable from /events/sources/blr-today/export.
"""
import hashlib
import json
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen
from urllib.parse import urlsplit

from backend.shared.free_events import instant, payload, request_json, safe_provider_url, text
from backend.shared.global_events import point

RELEASE = 'https://api.github.com/repos/blr-today/dataset/releases/latest'
DOWNLOAD = 'https://github.com/blr-today/dataset/releases/latest/download/events.db'
LICENCE = 'https://opendatacommons.org/licenses/odbl/1-0/'
EXPORT = 'https://www.newfind.events/api/event/sources/blr-today/export'
MAX_BYTES = 16 * 1024 * 1024
TRAVEL_TAGS = {'OUTDOORS/HERITAGE-WALK', 'OUTDOORS/NATURE-WALK', 'OUTDOORS/TREK', 'OUTDOORS/CAMPING'}


def topic(raw):
    tags = raw.get('keywords') or []
    if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
        return None
    if 'LOW-QUALITY' in tags:
        return None
    if raw.get('@type') == 'MusicEvent':
        return 'Music'
    # A book discussion about travel, dance tour or marathon is not a trip.
    if raw.get('@type') in ('LiteraryEvent', 'SportsEvent', 'DanceEvent') or 'FITNESS/RUNNING' in tags:
        return None
    if TRAVEL_TAGS.intersection(tags) or re.search(r'\b(?:camping|trekking|heritage walk|walking tour)\b', text(raw.get('name')), re.I):
        return 'Travel'
    return None


def normalize(raw, *, since, until):
    category = topic(raw)
    start, end = instant(raw.get('startDate')), instant(raw.get('endDate'))
    url = safe_provider_url('blr-today', raw.get('url'))
    if not category or not start or not end or not since <= start < until or end <= start or not url:
        return None
    status = str(raw.get('eventStatus') or 'EventScheduled').rsplit('/', 1)[-1]
    if status not in ('EventScheduled', 'EventCancelled', 'EventRescheduled'):
        return None
    mode = str(raw.get('eventAttendanceMode') or 'OfflineEventAttendanceMode').rsplit('/', 1)[-1]
    if mode != 'OfflineEventAttendanceMode':
        return None  # This source's new categories are physical trips and shows.
    place = raw.get('location')
    if not isinstance(place, dict) or not isinstance(place.get('geo'), dict):
        return None
    geo = place['geo']
    coords = point(geo.get('latitude'), geo.get('longitude'), (6, 38, 68, 98))
    identity_coords = coords  # Preserve source/session identity when correcting venue metadata.
    address = place.get('address') or {}
    # Require explicit Indian locality; never use a city centre for a missing venue.
    if isinstance(address, dict):
        country = text(address.get('addressCountry')).upper()
        city = text(address.get('addressLocality'))
        street = text(address.get('streetAddress'))
        if country not in ('IN', 'INDIA'):
            return None
    elif isinstance(address, str):
        street = text(address)
        city = next((name for name in ('Bengaluru', 'Bangalore', 'Hyderabad', 'Mumbai')
                     if re.search(r'\b' + name + r'\b', street, re.I)), '')
    else:
        return None
    city = 'Bengaluru' if city.lower() in ('bangalore', 'bengaluru') else city
    if not coords or not city or not (text(place.get('name')) or street):
        return None
    geo_source = None
    # The upstream chain template attaches Whitefield's point to Hyderabad shows.
    # Venue-specific point verified 2027-01-02 on Windmills' OWN embedded map:
    # https://windmills-india.com/index.html -> placemark Gachibowli, not a city centroid.
    if (urlsplit(url).hostname in ('total-environment.com', 'www.total-environment.com')
            and urlsplit(url).path.startswith('/music-and-events/')
            and text(place.get('name')).casefold() == 'windmills craftworks'
            and 'raheja commerzone' in street.casefold() and 'hyderabad' in street.casefold()):
        coords, city = {'latitude': 17.429903, 'longitude': 78.381441}, 'Hyderabad'
        geo_source = 'https://www.google.com/maps/d/kml?mid=1E38TvBjQYxuvdm8TZItOvc82ZiBOsK8&forcekml=1'
    # Never publish an explicit Hyderabad address under Bengaluru's map point.
    if 'hyderabad' in (city + ' ' + street).casefold() and not (17.1 <= coords['latitude'] <= 17.9 and 78.0 <= coords['longitude'] <= 79.0):
        return None
    location = {**coords, 'city': city, 'country': 'IN', 'name': text(place.get('name')) or street,
                'address': street, 'discovery_region': 'Asia', 'source_price': None,
                'price_known': False, 'source_license': LICENCE, 'source_export': EXPORT}
    if geo_source:
        location['venue_coordinate_source'] = geo_source
    # Ticket grids may contain conditional free entry, cover charges or sold tiers.
    # Link through for current admission instead of turning ambiguous offers into Free.
    description = text(raw.get('name')) + '\n\nSource: BLR.Today — https://blr.today/dataset . '
    description += 'Database: ODbL 1.0; individual contents: DbCL 1.0. ' + LICENCE + '\n'
    description += 'Event facts selected and reformatted for NewFind. Download the adapted database: ' + EXPORT + '\n'
    description += 'Check the original listing for current prices, registration, availability and updates.'
    if geo_source:
        description += '\nVenue coordinates corrected from Windmills official venue map: ' + geo_source
    identifier = hashlib.sha256((url + '|' + start.isoformat() + '|' + str(identity_coords)).encode()).hexdigest()
    organizer = raw.get('organizer') or {}
    organization = organizer.get('name', '') if isinstance(organizer, dict) else ''
    result = payload('blr-today', identifier, raw.get('name'), start, end, location, url, description,
                     zone='Asia/Kolkata', organization=organization, tags=[category])
    if result:
        result.update(category=category, currency='INR', status='cancelled' if status == 'EventCancelled' else 'published')
    return result


def download():
    request = Request(DOWNLOAD, headers={'User-Agent': 'NewFind/1.0 (+https://www.newfind.events)'})
    try:
        with urlopen(request, timeout=30) as response:
            body = response.read(MAX_BYTES + 1)
    except (OSError, ValueError):
        raise RuntimeError('BLR.Today dataset download failed') from None
    if len(body) > MAX_BYTES or not body.startswith(b'SQLite format 3\x00'):
        raise ValueError('Invalid or oversized BLR.Today database')
    return body


def read_rows(body):
    if len(body) > MAX_BYTES or not body.startswith(b'SQLite format 3\x00'):
        raise ValueError('Invalid or oversized BLR.Today database')
    with sqlite3.connect(':memory:') as db:
        db.deserialize(body)
        db.execute('PRAGMA query_only=ON')
        # Do not execute provider-defined views, triggers or extensions.
        kind = db.execute("SELECT type FROM sqlite_master WHERE name='events'").fetchone()
        if kind != ('table',):
            raise ValueError('Expected events table')
        rows = db.execute('SELECT event_json FROM events LIMIT 5001').fetchall()
        if len(rows) > 5000:
            raise ValueError('BLR.Today row limit exceeded')
        return [json.loads(row[0]) for row in rows if isinstance(row[0], str) and len(row[0]) < 100000]


def collect(*, since, until, quota=300, fetch=None, fetch_bytes=None):
    try:
        release = (fetch or request_json)(RELEASE)
        if not isinstance(release, dict):
            raise ValueError('Invalid BLR.Today release metadata')
        published = instant(release.get('published_at'))
        if not published or published < datetime.now(timezone.utc) - timedelta(days=3):
            raise ValueError('BLR.Today release is stale')
        raw_rows = read_rows((fetch_bytes or download)())
        events = []
        for raw in raw_rows:
            if not isinstance(raw, dict):
                continue
            event = normalize(raw, since=since, until=until)
            if event:
                events.append(event)
        events.sort(key=lambda e: (e['start_date'], e['external_id']))
        return events[:quota], []
    except (RuntimeError, ValueError, TypeError, sqlite3.Error) as error:
        return [], [{'scope': 'blr-today', 'error': str(error)}]
