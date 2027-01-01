"""Discovery category aliases and topics retained in imported titles/tags.

Older imports put concerts in Creative and walking tours in Other. Match that
published topic metadata at query time so existing rows work without a resync.
Descriptions are deliberately excluded: they often advertise unrelated events.
"""

CATEGORY_ALIASES = {
    'technology': ('technology', 'tech'),
    'music': ('music', 'musique', 'muziek', 'musik', 'concert', 'concerts'),
    'travel': ('travel', 'travel & outdoors', 'travel and outdoors', 'tours', 'tourism'),
    'food & drink': ('food & drink', 'food and drink', 'food'),
    'arts & culture': ('arts & culture', 'arts and culture', 'culture'),
}

TOPIC_TERMS = {
    'music': ('concert', 'music', 'musique', 'muziek', 'musik', 'jazz',
              'orchestra', 'orchestral', 'symphony',
              'symphonie', 'piano', 'chorale', 'choir'),
    'travel': ('travel', 'tourism', 'sightseeing', 'hiking', 'randonnée',
               'randonnee', 'balade', 'balades', 'guided tour', 'walking tour',
               'visite guidée', 'visites guidées', 'visite guidee', 'visites guidees',
               'city tour', 'city tours', 'wandeling', 'rondleiding'),
}


def imported_topic(title, tags):
    import re

    value = ' ' + ' '.join(re.findall(r'\w+', ' '.join([title, *tags]).lower())) + ' '
    return next((name.title() for name, words in TOPIC_TERMS.items()
                 if any(' ' + word + ' ' in value for word in words)), None)


def canonical_category(value):
    value = ' '.join(str(value).strip().lower().split())
    return next((name for name, aliases in CATEGORY_ALIASES.items() if value in aliases), value)


def category_clause(event, value):
    """SQL predicate, applied before radius/price filtering and pagination.

    Comma-separated categories are alternatives. Other filter dimensions still
    narrow the result; a category never silently removes dates or geography.
    """
    from sqlalchemy import String, and_, cast, func, or_

    selected = {canonical_category(part) for part in value.split(',') if part.strip()}
    if not selected or 'all' in selected:
        return None
    stored = func.lower(func.trim(event.category))
    # Match whole topic words, not substrings such as 'tour' in 'tournament'.
    # Native rows retain the organiser's explicitly chosen category.
    title = ' ' + func.lower(func.coalesce(event.title, '')) + ' '
    tags = ' ' + func.lower(func.coalesce(cast(event.tags, String), '')) + ' '
    for symbol in ('[', ']', '"', ',', ':', ';', '-', '/', '(', ')', '.', '!', '?', '\n'):
        title = func.replace(title, symbol, ' ')
        tags = func.replace(tags, symbol, ' ')
    clauses = []
    for name in sorted(selected):
        exact = stored.in_(CATEGORY_ALIASES.get(name, (name,)))
        if name in TOPIC_TERMS:
            topic = or_(*(field.like('% ' + word + ' %')
                          for word in TOPIC_TERMS[name] for field in (title, tags)))
            exact = or_(exact, and_(event.source != 'native', topic))
        clauses.append(exact)
    return or_(*clauses)
