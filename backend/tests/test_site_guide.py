"""The public assistant cannot exceed its durable request allowance."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import sqlite3

from backend.tests.test_core_integration import core  # noqa: F401


def test_site_guide_atomic_limits_and_restart(core):
    client, restart = core
    url = '/event/site-guide/permit'
    assert client.post(url, json={'visitor': 'invalid'}).status_code == 422
    assert client.post(url, json={'visitor': 'a' * 64, 'message': 'never stored'}).status_code == 422
    with ThreadPoolExecutor(10) as pool:
        codes = list(pool.map(lambda _: client.post(url, json={'visitor': 'a' * 64}).status_code, range(10)))
    assert codes.count(200) == 6 and codes.count(429) == 4, codes
    restart('event')
    assert client.post(url, json={'visitor': 'a' * 64}).status_code == 429
    assert client.post(url, json={'visitor': 'b' * 64}).status_code == 200
    with sqlite3.connect(client.qa_database_root / 'event.db') as db:
        rows = db.execute('SELECT key,used FROM site_guide_usage').fetchall()
        assert next(used for key, used in rows if key.startswith('global:')) == 7
        assert [x[1] for x in db.execute('PRAGMA table_info(site_guide_usage)')] == ['key', 'used', 'expires_at']
        db.execute("UPDATE site_guide_usage SET used=500 WHERE key LIKE 'global:%'")
        db.commit()
    assert client.post(url, json={'visitor': 'c' * 64}).status_code == 429
    with sqlite3.connect(client.qa_database_root / 'event.db') as db:
        assert db.execute("SELECT used FROM site_guide_usage WHERE key LIKE 'global:%'").fetchone()[0] == 500
        # An expired counter can be removed without touching private chat data.
        db.execute('UPDATE site_guide_usage SET expires_at=?', ((datetime.utcnow() - timedelta(days=1)).isoformat(' '),))
        db.commit()
    assert client.post(url, json={'visitor': 'a' * 64}).status_code == 200
