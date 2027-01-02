"""Published admission prices, separate from NewFind's native ticket amounts.

The OpenAgenda Opendatasoft export has conditions text, not the v2 API's
offersAggregate. Read only the conditions paragraph, never the event prose.
Unknown, conditional and donation-only prices must not become free tickets.
"""
import math
import re

NUMBER = r'\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,4})?|\d+(?:[.,]\d{1,4})?'
DASH = r'\.?[-–—]+(?!\s*\d)'
SHARED = rf'(?:(?:{NUMBER})\s*(?:/|-|–|à|,|et|ou)\s*)*'
AMOUNT = re.compile(
    rf'(?<![\d.,])(?:'
    rf'(?P<before>€|eur|chf)\s*(?P<a>{NUMBER})(?:\s*[-–]\s*(?P<a2>{NUMBER}))?(?:{DASH})?'
    rf'|(?P<b>{SHARED}(?:{NUMBER}))(?:{DASH})?\s*(?P<after>€|euros?\b|eur\b|chf\b)(?:{DASH})?'
    rf'|(?P<c>{NUMBER}){DASH})', re.I)
FREE = re.compile(r'^(?:entrée\s+|accès\s+|inscription\s+)?(?:gratuit(?:e|é totale)?|libre)\b', re.I)
QUALIFIED = re.compile(r'\b(?:pour|jusqu|aux?|moins|avec|enfants?|ans)\b', re.I)
NOT_ENTRY = re.compile(r'(?:annuel(?:le)?|abonnement|location|caution|adhésion|parking)[^;|/\n]{0,30}$', re.I)
STARTING = re.compile(r'(?:à partir de|partir de|dès)\s*$', re.I)
EXTRA = re.compile(r'\+\s*(?:droit|entrée|billet)|en supplément|\+\s*\d+\s*€', re.I)
NOTICE = 'This listing shows the next published session'


def _result(minimum, maximum, currency, starting=False):
    return {'min': minimum, 'max': maximum, 'currency': currency, 'from': starting,
            'type': 'free' if maximum == 0 else 'from' if starting else 'fixed' if minimum == maximum else 'range'}


def conditions_from_description(description):
    parts = str(description or '').split('\n\n')
    index = next((i for i, part in enumerate(parts) if part.startswith(NOTICE)), -1)
    return parts[index - 1] if index >= 2 else None


def parse_conditions(conditions, country=None):
    text = re.sub(r'\s+', ' ', re.sub(r'https?://\S+', ' ', str(conditions or ''))).strip()
    amounts, currencies = [], set()
    starting = bool(EXTRA.search(text))
    for match in AMOUNT.finditer(text):
        before, a, a2, b, after, c = (match.group(k) for k in ('before', 'a', 'a2', 'b', 'after', 'c'))
        preceding = text[:match.start()]
        if re.match(r'^\s*/\s*min', text[match.end():], re.I) or NOT_ENTRY.search(preceding):
            continue
        if c and country != 'CH':
            continue
        currencies.add('CHF' if c or (before or after or '').lower() == 'chf' else 'EUR')
        numbers = [n for n in (a, a2) if n] if a else [c] if c else re.findall(NUMBER, b)
        amounts.extend(float(re.sub(r'[ \u00a0\u202f]', '', n).replace(',', '.')) for n in numbers)
        starting = starting or bool(STARTING.search(preceding))
    if not amounts:
        unconditional = re.sub(r'\bpour\s+tous\b', '', text, flags=re.I)
        return _result(0, 0, 'CHF' if country == 'CH' else 'EUR') if FREE.search(text) and not QUALIFIED.search(unconditional) else None
    if len(currencies) != 1 or any(not math.isfinite(n) for n in amounts):
        return None
    return _result(min(amounts), max(amounts), next(iter(currencies)), starting and max(amounts) > 0)


def structured_price(aggregate):
    """Use a complete v2 aggregate if supplied; partial tier grids are unsafe."""
    if not isinstance(aggregate, dict):
        return None
    price = aggregate.get('price')
    if not isinstance(price, dict) or aggregate.get('pricing') not in ('free', 'paid', 'mixed'):
        return None
    low, high, currency = price.get('minCents'), price.get('maxCents'), price.get('currency')
    if (type(low) is not int or type(high) is not int or not 0 <= low <= high
            or not isinstance(currency, str) or not re.fullmatch('[A-Z]{3}', currency)
            or (high == 0 and aggregate.get('pricing') != 'free')):
        return None
    return _result(low / 100, high / 100, currency)


def source_price(event):
    get = event.get if isinstance(event, dict) else lambda key, default=None: getattr(event, key, default)
    source = get('source', 'native')
    if source == 'native':
        return None
    loc = get('location') or {}
    if source in ('openagenda', 'gridzae', 'nyc-parks', 'fossunited', 'techsnap', 'blr-today'):
        if 'source_price' in loc:
            return loc['source_price']
        if source == 'openagenda':
            return parse_conditions(conditions_from_description(get('description')), loc.get('country'))
    amount = float(get('price') or 0)
    return _result(amount, amount, get('currency') or 'EUR') if amount > 0 and math.isfinite(amount) else None


def comparison_price(row):
    if row.get('source', 'native') == 'native':
        amount = float(row['price'])
        return _result(amount, amount, row['currency'])
    return row.get('source_price') or source_price(row)


def matches_price(row, minimum, maximum, currency):
    price = comparison_price(row)
    if not price:
        return False
    # Free is currency independent. Never compare paid amounts across currencies.
    if price['max'] == 0:
        return minimum is None or minimum == 0
    return (price['currency'] == currency and maximum != 0
            and (minimum is None or price['max'] >= minimum)
            and (maximum is None or price['min'] <= maximum))


def price_sort_key(row):
    price = comparison_price(row)
    return (price is None, price['min'] if price else 0, row['start_date'], row['id'])


def backfill():
    """Only add admission metadata to imported rows; never alter ticket prices."""
    from app.db.session import SessionLocal
    from app.models.event import Event
    changed = known = 0
    with SessionLocal() as db:
        for event in db.query(Event).filter(Event.source == 'openagenda').yield_per(200):
            location = dict(event.location or {})
            if 'source_price' in location:
                continue
            price = source_price(event)
            event.location = {**location, 'source_price': price, 'price_known': price is not None}
            changed += 1
            known += price is not None
        db.commit()
    print(f'Admission metadata backfilled: {changed}; published prices: {known}; native ticket amounts unchanged', flush=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--backfill', action='store_true', required=True)
    parser.parse_args()
    backfill()
