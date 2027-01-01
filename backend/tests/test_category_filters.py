"""Exercise category predicates on real SQL, including legacy provider rows."""
from datetime import datetime
from uuid import uuid4

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.services.event.app.models.event import Base, Event, EventStatus
from backend.shared.event_categories import category_clause
from backend.shared.free_events import category
from backend.tests.test_core_integration import core


@pytest.fixture
def catalogue():
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        for label, category, title, tags, source in [
            ('tech', 'Technology', 'Developer meetup', [], 'native'),
            ('legacy-music', 'Creative', 'Concert du Nouvel An', [], 'openagenda'),
            ('tag-music', 'Other', 'A winter evening', ['Jazz'], 'openagenda'),
            ('music', 'Music', 'Orchestra night', [], 'native'),
            ('travel', 'Other', 'Balade nature', [], 'openagenda'),
            ('guided', 'Other', 'A guided tour of the city', [], 'openagenda'),
            ('unrelated', 'Creative', 'Drawing workshop', [], 'openagenda'),
            ('substring', 'Sports', 'Tournament and rocket contest', [], 'openagenda'),
            ('native', 'Business', 'Music industry business panel', [], 'native'),
            ('food', 'Food & Drink', 'Dinner club', [], 'native'),
        ]:
            db.add(Event(id=uuid4(), organizer_id=uuid4(), slug=label, title=title,
                         category=category, tags=tags, source=source,
                         description='Concert and travel are mentioned only in boilerplate.',
                         start_date=datetime(2035, 1, 1), end_date=datetime(2035, 1, 2),
                         status=EventStatus.PUBLISHED))
        db.commit()
        yield db
    engine.dispose()


def results(db, value, offset=0, limit=200):
    query = db.query(Event)
    predicate = category_clause(Event, value)
    if predicate is not None:
        query = query.filter(predicate)
    return [row.slug for row in query.order_by(Event.slug).offset(offset).limit(limit)]


@pytest.mark.parametrize('name', ['Technology', 'technology', 'TECH', ' Tech '])
def test_technology_aliases(catalogue, name):
    assert results(catalogue, name) == ['tech']


def test_imported_music_uses_topic_metadata_without_broad_creative_fallback(catalogue):
    assert results(catalogue, 'Music') == ['legacy-music', 'music', 'tag-music']
    assert results(catalogue, 'Travel') == ['guided', 'travel']
    assert results(catalogue, 'food') == ['food']


def test_category_alternatives_and_pagination(catalogue):
    expected = ['legacy-music', 'music', 'tag-music', 'tech']
    assert results(catalogue, 'Tech,Music') == expected
    assert results(catalogue, 'Music,tech, music', 1, 2) == expected[1:3]


def test_unknown_categories_and_sql_patterns_do_not_broaden_results(catalogue):
    assert results(catalogue, 'unknown') == []
    assert results(catalogue, '%') == []
    assert results(catalogue, 'Travel,unknown') == ['guided', 'travel']
    assert len(results(catalogue, 'All')) == 10


def test_refresh_stores_the_same_public_categories():
    assert category('Concert de quartier', []) == 'Music'
    assert category('An evening together', ['jazz']) == 'Music'
    assert category('Visites guidées publiques', []) == 'Travel'
    assert category('Balade Nature', []) == 'Travel'
    assert category('Technology meetup', []) == 'Technology'
    assert category('Tournament', []) != 'Music'


def test_search_api_recovers_legacy_topics_and_preserves_other_filters(core):
    import httpx
    from backend.tests.test_free_events import oa, SINCE
    from backend.shared.free_events import normalize_openagenda

    client, _ = core
    template = normalize_openagenda(oa(), since=SINCE)
    with httpx.Client(trust_env=False) as private:
        for label, category, title, mode, state in [
            ('concert', 'Creative', 'Category QA concert', 'In-Person', 'published'),
            ('tech', 'Technology', 'Category QA developers', 'Online', 'published'),
            ('walk', 'Other', 'Category QA guided tour', 'In-Person', 'published'),
            ('cancelled', 'Music', 'Category QA concert cancelled', 'In-Person', 'cancelled'),
            ('other', 'Creative', 'Category QA painting', 'In-Person', 'published'),
        ]:
            response = private.post(client.event_internal_url + '/events/ingest',
                headers={'X-Internal-Key': client.internal_api_key},
                json={**template, 'external_id': 'category-qa-' + label, 'title': title,
                      'category': category, 'tags': [], 'event_type': mode, 'status': state})
            assert response.status_code == 200, response.text

    def search(**params):
        response = client.get('/event/search', params={'q': 'Category QA', **params})
        assert response.status_code == 200, response.text
        return [row['title'] for row in response.json()]

    assert search(category='Music') == ['Category QA concert']
    assert search(category='travel') == ['Category QA guided tour']
    assert search(category='TECH') == ['Category QA developers']
    assert set(search(category='Tech,Music')) == {'Category QA concert', 'Category QA developers'}
    assert search(category='Tech,Music', event_type='Online') == ['Category QA developers']
    assert search(category='Music', date_from='2036-01-01') == []
    assert search(category='Music', lat=0, lng=0, radius=5) == []
    assert len(search(category='Tech,Music', limit=1, offset=1)) == 1
