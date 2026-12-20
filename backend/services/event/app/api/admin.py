"""Admin console: events. Reached only through the gateway's `/event/admin/*`
check, which re-reads the caller's role from the auth database on every call.

Removing an event hides it from everyone but its organiser, stops new bookings
and locks it against edits. It never deletes the row or its tickets, and
"restore" puts it back exactly as it was.
"""
from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.event_endpoints import _cache_invalidate
from app.db.session import get_db
from app.models.event import Event, EventStatus
from app.schemas.event_schemas import EventOut
from backend.shared.admin import Justified, admin, record

router = APIRouter(prefix="/events/admin", tags=["Admin"])


class Moderation(Justified):
    action: Literal["remove", "restore"]


@router.get("/events", dependencies=[Depends(admin)])
def list_events(q: Optional[str] = Query(None, max_length=200), status: Optional[EventStatus] = None,
                state: Literal["all", "live", "removed"] = "all", source: Optional[str] = Query(None, max_length=50),
                organizer_id: Optional[UUID] = None, limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                db: Session = Depends(get_db)):
    """Every event, drafts and private ones included — the console is where an
    admin finds what to moderate."""
    query = db.query(Event)
    if q: query = query.filter(Event.title.ilike(f"%{q.strip()}%"))
    if status: query = query.filter(Event.status == status)
    if state == "live": query = query.filter(Event.removed_at.is_(None))
    if state == "removed": query = query.filter(Event.removed_at.is_not(None))
    if source: query = query.filter(Event.source == source)
    if organizer_id: query = query.filter(Event.organizer_id == organizer_id)
    total = query.count()
    rows = query.order_by(Event.created_at.desc(), Event.id).offset(offset).limit(limit).all()
    return {"total": total, "items": [EventOut.model_validate(row).model_dump(mode="json") for row in rows]}


@router.post("/events/{event_id}/moderation", response_model=EventOut)
def moderate_event(event_id: UUID, change: Moderation, claims=Depends(admin), db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    removing = change.action == "remove"
    if bool(event.removed_at) == removing:
        raise HTTPException(409, "The event is already " + ("removed" if removing else "live"))
    event.removed_at = datetime.utcnow() if removing else None
    event.removed_reason = change.reason if removing else None
    db.flush()
    record(claims, "event." + change.action, "event", event.id, change.reason,
           {"title": event.title, "organizer_id": str(event.organizer_id), "status": event.status.value,
            "tickets_sold": event.tickets_sold or 0})
    db.commit()
    db.refresh(event)
    _cache_invalidate()
    return event
