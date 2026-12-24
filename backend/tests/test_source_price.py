"""Admission evidence must survive ingestion and filter before pagination."""
from datetime import datetime, timezone

import httpx
import pytest

from backend.shared.free_events import normalize_openagenda
from backend.shared.source_price import parse_conditions, source_price, structured_price
from backend.tests.test_core_integration import core
from backend.tests.test_free_events import oa


@pytest.mark.parametrize('text,low,high,currency,starting', [
    ('Gratuit', 0, 0, 'EUR', False),
    ('Entrée libre - chapeau à la sortie', 0, 0, 'EUR', False),
    ('Gratuité totale\nPas de réservation.', 0, 0, 'EUR', False),
    ('Entrée adulte : 5€', 5, 5, 'EUR', False),
    ('De 13.35 € à 26.97 €', 13.35, 26.97, 'EUR', False),
    ('De 0 € à 7.29 €', 0, 7.29, 'EUR', False),
    ('14 / 10€ - sur réservation', 10, 14, 'EUR', False),
    ('de 6 à 22€', 6, 22, 'EUR', False),
    ('Tarifs : Adultes 15 € 13-17 ans 10 € 5-12 ans 5 €', 5, 15, 'EUR', False),
    ('Tarifs : 10 € / 7 € (tarif réduit), Billet annuel : 25 €.', 7, 10, 'EUR', False),
    ('À partir de 16,50 €', 16.5, 16.5, 'EUR', True),
    ('4 € pour la visite + droit d’entrée au musée.', 4, 4, 'EUR', True),
    ('Tarif plein : CHF 10.- ; Tarif réduit : CHF 5.-', 5, 10, 'CHF', False),
    ('CHF 30.– - CHF 120.–\nT +41 22 418 36 18', 30, 120, 'CHF', False),
    ('Dès 25.-', 25, 25, 'CHF', True),
    ('15.- à 40.-', 15, 40, 'CHF', False),
])
def test_published_conditions(text, low, high, currency, starting):
    price = parse_conditions(text, 'CH' if currency == 'CHF' else 'BE')
    assert price == {'min': low, 'max': high, 'currency': currency, 'from': starting,
                     'type': 'free' if high == 0 else 'from' if starting else 'fixed' if low == high else 'range'}


@pytest.mark.parametrize('text', [
    'Sur réservation', 'Prix libre', 'Divers tarifs',
    'Guide offert, entrée du musée payante',
    'Gratuit pour les porteurs de projets, sur inscription',
    'Gratuit enfants de moins de 12 ans',
    'Ticketcorner, T 0900 800 800 (CHF 1.19/min, réseau fixe)',
    'Don du sang ouvert de 18 à 70 ans',
    'tarif adult 3000 HUF; tarif réduit 1500 HUF', '10 € ou CHF 12',
])
def test_missing_or_ambiguous_prices_stay_unknown(text):
    assert parse_conditions(text) is None


def test_structured_offers_are_complete_and_do_not_infer_free_from_zero():
    aggregate = {'pricing': 'paid', 'price': {'minCents': 1700, 'maxCents': 2500, 'currency': 'EUR'}}
    assert structured_price(aggregate)['min'] == 17
    assert structured_price(aggregate)['max'] == 25
    assert structured_price({**aggregate, 'price': None}) is None
    assert structured_price({'pricing': 'mixed', 'price': {'minCents': 0, 'maxCents': 0, 'currency': 'EUR'}}) is None
    assert structured_price({'pricing': 'donation', 'price': {'minCents': 500, 'maxCents': None, 'currency': 'EUR'}}) is None
    assert structured_price({'pricing': 'free', 'price': {'minCents': 0, 'maxCents': 0, 'currency': 'EUR'}})['type'] == 'free'


def test_event_prose_and_native_location_metadata_are_not_admission_evidence():
    event = {'source': 'openagenda', 'price': 0, 'location': {},
             'description': 'Un concert à 99 €.\n\nThis listing shows the next published session.'}
    assert source_price(event) is None
    assert source_price({**event, 'source': 'native', 'location': {'source_price': {'min': 5}}}) is None


def test_api_ingest_price_filters_pagination_currency_and_radius(core):
    client, restart = core
    headers = {'X-Internal-Key': client.internal_api_key}
    rows = [('unknown', 'Sur réservation', 'BE'), ('free', 'Gratuit', 'BE'),
            ('paid', 'Entrée adulte : 5€', 'BE'), ('range', 'De 10 € à 20 €', 'BE'),
            ('swiss', 'CHF 30.– - CHF 120.–', 'CH')]
    ids = {}
    for label, conditions, country in rows:
        raw = {**oa(), 'uid': 'pricing-' + label, 'title_fr': 'Pricing QA ' + label,
               'conditions_fr': conditions, 'location_countrycode': country}
        event = normalize_openagenda(raw, since=datetime(2035, 12, 25, tzinfo=timezone.utc))
        response = httpx.post(client.event_internal_url + '/events/ingest', headers=headers, json=event, trust_env=False)
        assert response.status_code == 200, response.text
        data = response.json()
        ids[label] = data['id']
        assert data['price'] == 0, 'Provider admission must not replace the native ticket amount'
    def search(**kwargs):
        response = client.get('/event/search', params={'q': 'Pricing QA', **kwargs})
        assert response.status_code == 200, response.text
        return response.json()
    assert [r['id'] for r in search(price_max=0, limit=1)] == [ids['free']]
    assert [r['id'] for r in search(price_min=5, price_max=5, currency='EUR', limit=1)] == [ids['paid']]
    ordered = search(currency='EUR', sort='price', limit=2)
    assert [r['id'] for r in ordered] == [ids['free'], ids['paid']]
    assert [r['id'] for r in search(currency='EUR', sort='price', limit=2, offset=2)] == [ids['range']]
    assert [r['id'] for r in search(price_min=20, currency='CHF')] == [ids['swiss']]
    restart('event')
    assert search(price_min=5, price_max=5, currency='EUR')[0]['source_price']['type'] == 'fixed'
    # 222 km north of the location: only the newly supported wider radius matches.
    assert search(lat=52.85, lng=4.35, radius=200) == []
    assert len(search(lat=52.85, lng=4.35, radius=250)) == len(rows)
    assert client.get('/event/search', params={'radius': 251}).status_code == 422
    # A legacy row is backfilled without changing checkout amounts or native rows.
    import json
    import os
    from pathlib import Path
    import sqlite3
    import subprocess
    import sys
    from uuid import uuid4
    database = client.qa_database_root / 'event.db'
    with sqlite3.connect(database) as db:
        columns = [r[1] for r in db.execute('PRAGMA table_info(events)')]
        row = list(db.execute('SELECT * FROM events WHERE id=?', (ids['paid'].replace('-', ''),)).fetchone())
        location = json.loads(row[columns.index('location')])
        location.pop('source_price')
        db.execute('UPDATE events SET location=? WHERE id=?', (json.dumps(location), ids['paid'].replace('-', '')))
        native_id = uuid4().hex
        row[columns.index('id')] = native_id
        row[columns.index('slug')] = native_id
        row[columns.index('title')] = 'Native preserved admission backfill'
        row[columns.index('source')] = 'native'
        row[columns.index('external_id')] = None
        row[columns.index('price')] = 7.5
        row[columns.index('currency')] = 'USD'
        db.execute('INSERT INTO events VALUES (' + ','.join('?' for _ in columns) + ')', row)
        original_native = tuple(row)
    root = Path(__file__).resolve().parents[2]
    result = subprocess.run([sys.executable, '-m', 'backend.shared.source_price', '--backfill'],
        cwd=root / 'backend/services/event',
        env={**os.environ, 'PYTHONPATH': str(root), 'DATABASE_URL': f'sqlite:///{database}'},
        capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    with sqlite3.connect(database) as db:
        assert db.execute('SELECT * FROM events WHERE id=?', (native_id,)).fetchone() == original_native
        location, amount = db.execute('SELECT location,price FROM events WHERE id=?', (ids['paid'].replace('-', ''),)).fetchone()
        assert json.loads(location)['source_price']['min'] == 5
        assert amount == 0
