"""Techsnap's CC BY 4.0 feed. Published hours/venue points only; no inferred times.
https://techsnap.in/events/widget — free reuse with attribution and source links.
"""
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from backend.shared.free_events import payload, request_json, safe_provider_url, text
from backend.shared.global_events import point

FEED = 'https://techsnap.in/events/feed.json'
ZONE = ZoneInfo('Asia/Kolkata')


def hours(raw):
    try:
        start = datetime.fromisoformat(raw['start_date'] + 'T' + raw['start_time_ist']).replace(tzinfo=ZONE)
        end = datetime.fromisoformat((raw.get('end_date') or raw['start_date']) + 'T' + raw['end_time_ist']).replace(tzinfo=ZONE)
        return (start, end) if end > start else (None, None)
    except (KeyError, ValueError, TypeError):
        return None, None


def event_schema(body, url):
    for value in re.findall(r'<script\b[^>]*type=[\"\x27]application/ld\+json[\"\x27][^>]*>(.*?)</script>', body, re.S | re.I):
        try:
            data = json.loads(value)
        except ValueError:
            continue
        rows = data.get('@graph', [data]) if isinstance(data, dict) else data
        if not isinstance(rows, list):
            continue
        for row in rows:
            if isinstance(row, dict) and row.get('url') == url and str(row.get('@type', '')).endswith('Event'):
                return row
    return {}


def normalize(raw, schema, *, since, until):
    start, end = hours(raw)
    url = raw.get('url')
    if not start or start < since or start >= until or not safe_provider_url('techsnap', url):
        return None
    if raw.get('country') != 'India' or schema.get('url') != url:
        return None
    if schema.get('eventStatus') not in (None, 'https://schema.org/EventScheduled', 'https://schema.org/EventCancelled'):
        return None
    mode = raw.get('mode')
    attendance = schema.get('eventAttendanceMode')
    if attendance == 'https://schema.org/OnlineEventAttendanceMode' or re.search(r'\((?:online|virtual)\)', text(raw.get('title')), re.I):
        mode = 'online'
    if mode not in ('online', 'in_person', 'hybrid'):
        return None
    place = schema.get('location') or {}
    if not isinstance(place, dict):
        return None
    address = place.get('address') or {}
    geo = place.get('geo') or {}
    if not isinstance(address, dict) or not isinstance(geo, dict):
        return None
    coords = point(geo.get('latitude'), geo.get('longitude'), (6, 38, 68, 98))
    city = text(raw.get('city') or address.get('addressLocality'))
    if mode == 'online':
        coords, city = {'latitude': 0, 'longitude': 0}, 'Online'
    elif address.get('addressCountry') != 'IN' or not city:
        return None
    if not coords:
        return None
    topics = [v for v in raw.get('topics', []) if isinstance(v, str)]
    category = 'Business' if 'startup-events' in topics or 'entrepreneur-events' in topics else 'Technology'
    free = raw.get('free') is True
    price = {'min': 0, 'max': 0, 'currency': 'INR', 'from': False, 'type': 'free'} if free else None
    location = {**coords, 'city': city, 'country': 'IN', 'venue': 'Online' if mode == 'online' else text(raw.get('venue') or place.get('name')),
                'address': '' if mode == 'online' else text(raw.get('address')), 'discovery_region': 'Asia',
                'source_price': price, 'price_known': free}
    description = text(raw.get('title')) + '\n\nTech events in India, updated by Techsnap — https://techsnap.in/events .\n'
    description += 'Source: https://techsnap.in/events/widget . CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/ . '
    description += 'Event facts reformatted for NewFind. Check the original listing for registration, prices and updates.'
    result = payload('techsnap', url.rstrip('/').rsplit('/', 1)[-1], raw.get('title'), start, end, location, url,
                     description, zone='Asia/Kolkata', organization=raw.get('organiser'), tags=[category, *topics])
    if result:
        result.update(status='cancelled' if schema.get('eventStatus') == 'https://schema.org/EventCancelled' else 'published', category=category, currency='INR', event_type={'online': 'Online', 'hybrid': 'Hybrid', 'in_person': 'In-Person'}[mode])
    return result


def collect(*, since, until, quota=300, fetch=None, fetch_text=None, cache_path=None):
    fetch = fetch or request_json
    fetch_text = fetch_text or (lambda url: request_json(url, as_text=True, attempts=1, timeout=8))
    path = Path(cache_path or os.environ.get('TECHSNAP_CACHE_PATH', '/app/data/techsnap-cache.json'))
    errors, cache = [], {}
    try:
        body = fetch(FEED)
        rows = body['items']
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise ValueError('Unexpected Techsnap feed format')
        try:
            cache = json.loads(path.read_text())
            if not isinstance(cache, dict):
                cache = {}
        except (OSError, ValueError):
            pass
        candidates = [r for r in rows if hours(r)[0] and since <= hours(r)[0] < until
                      and safe_provider_url('techsnap', r.get('url'))]
        # Interleave cities before applying the accepted-event quota so a busy
        # metro cannot consume the whole import. Inspect the complete bounded
        # feed instead of stopping at the first 60 detail pages.
        from collections import defaultdict, deque
        cities = defaultdict(deque)
        for raw in candidates:
            cities[text(raw.get('city')).casefold()].append(raw)
        candidates = []
        while cities:
            for city in list(cities):
                candidates.append(cities[city].popleft())
                if not cities[city]:
                    del cities[city]
        candidates = candidates[:min(max(quota * 4, 60), 300)]
        now = datetime.now(timezone.utc).timestamp()
        def load(raw):
            url = raw['url']
            saved = cache.get(url, {})
            try:
                if isinstance(saved, dict) and now - saved.get('saved_at', 0) < 86400:
                    schema = saved.get('schema', {})
                else:
                    schema = event_schema(fetch_text(url), url)
                return raw, schema, None
            except (RuntimeError, ValueError, TypeError) as error:
                return raw, {}, {'scope': 'techsnap-detail', 'error': str(error)}
        events = []
        with ThreadPoolExecutor(max_workers=2) as pool:
            for raw, schema, error in pool.map(load, candidates):
                if error:
                    errors.append(error)
                    continue
                if schema:
                    previous = cache.get(raw['url'], {})
                    stamp = previous.get('saved_at', 0) if isinstance(previous, dict) else 0
                    if not (now - stamp < 86400 and previous.get('schema') == schema):
                        stamp = now
                    cache[raw['url']] = {'schema': schema, 'saved_at': stamp}
                event = normalize(raw, schema, since=since, until=until)
                if event:
                    events.append(event)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_suffix('.tmp')
            temporary.write_text(json.dumps({url: value for url, value in cache.items() if isinstance(value, dict) and now-value.get('saved_at', 0) < 172800}))
            temporary.replace(path)
        except OSError:
            pass  # An unwritable cache must never turn valid events into a failed feed.
        return events[:quota], errors
    except (RuntimeError, KeyError, ValueError, TypeError) as error:
        return [], [{'scope': 'techsnap', 'error': str(error)}]
