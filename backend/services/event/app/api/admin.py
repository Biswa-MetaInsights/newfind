"""Admin console: events. Reached only through the gateway's `/event/admin/*`
check, which re-reads the caller's role from the auth database on every call.

Deleting ARCHIVES: the row is kept and marked deleted (`deleted_at`), and every
public and organiser route treats it as not found. An upcoming event is also
cancelled, and each ticket holder gets an in-app notice and an email (the
existing notice/mail outbox in workspace.py). "Restore" un-archives the record
for the organiser and admins; it stays cancelled, because its ticket holders
have already been told it is.
"""
from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.event_endpoints import _cache_invalidate
from app.api.workspace import queue_change
from app.db.session import get_db
from app.models.event import Event, EventStatus
from app.schemas.event_schemas import EventOut
from backend.shared.admin import Justified, admin, record
from backend.shared.security import internal

router = APIRouter(prefix="/events", tags=["Admin"])

LIVE = (EventStatus.PUBLISHED, EventStatus.REGISTRATION_CLOSED)


class Moderation(Justified):
    action: Literal["delete", "restore"]


class OrganizerArchive(Justified):
    actor_id: UUID
    actor_email: str = Field("", max_length=255)


def archive(db: Session, event: Event, actor: dict, reason: str) -> dict:
    """Mark one event deleted, cancelling it and notifying ticket holders if it
    hasn't happened yet. Returns the audit details. Caller commits."""
    notified = event.status in LIVE and event.end_date >= datetime.utcnow()
    details = {"title": event.title, "organizer_id": str(event.organizer_id), "status": event.status.value,
               "tickets_sold": event.tickets_sold or 0, "ticket_holders_notified": notified}
    if notified:
        queue_change(db, event, actor["sub"], "removed", {"status": {"old": event.status.value, "new": "cancelled"}},
                     message=(f"{event.title} has been cancelled and is no longer listed on NewFind. "
                              "Your ticket for it is no longer valid. We're sorry for the inconvenience."),
                     title=f"{event.title} has been cancelled")
        event.status = EventStatus.CANCELLED
    event.deleted_at = datetime.utcnow()
    event.deleted_reason = reason
    return details


@router.get("/admin/events", dependencies=[Depends(admin)])
def list_events(q: Optional[str] = Query(None, max_length=200), status: Optional[EventStatus] = None,
                state: Literal["all", "live", "deleted"] = "all", source: Optional[str] = Query(None, max_length=50),
                organizer_id: Optional[UUID] = None, limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                db: Session = Depends(get_db)):
    """Every event, drafts, private and deleted ones included — the console is
    where an admin finds what to moderate."""
    query = db.query(Event)
    if q: query = query.filter(Event.title.ilike(f"%{q.strip()}%"))
    if status: query = query.filter(Event.status == status)
    if state == "live": query = query.filter(Event.deleted_at.is_(None))
    if state == "deleted": query = query.filter(Event.deleted_at.is_not(None))
    if source: query = query.filter(Event.source == source)
    if organizer_id: query = query.filter(Event.organizer_id == organizer_id)
    total = query.count()
    rows = query.order_by(Event.created_at.desc(), Event.id).offset(offset).limit(limit).all()
    return {"total": total, "items": [EventOut.model_validate(row).model_dump(mode="json") for row in rows]}


@router.post("/admin/events/{event_id}/moderation", response_model=EventOut)
def moderate_event(event_id: UUID, change: Moderation, claims=Depends(admin), db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    deleting = change.action == "delete"
    if bool(event.deleted_at) == deleting:
        raise HTTPException(409, "The event is already " + ("deleted" if deleting else "live"))
    if deleting:
        details = archive(db, event, claims, change.reason)
    else:
        details = {"title": event.title, "organizer_id": str(event.organizer_id), "status": event.status.value}
        event.deleted_at = None
        event.deleted_reason = None
    db.flush()
    record(claims, "event." + change.action, "event", event.id, change.reason, details)
    db.commit()
    db.refresh(event)
    _cache_invalidate()
    return event


@router.post("/internal/organizer/{organizer_id}/archive", dependencies=[Depends(internal)])
def archive_organizer_events(organizer_id: UUID, change: OrganizerArchive, db: Session = Depends(get_db)):
    """Called by the auth service when an admin deletes an account: archive
    every event that account organises. Idempotent — already-deleted events are
    skipped, so a retried account deletion can't notify anyone twice."""
    actor = {"sub": str(change.actor_id), "email": change.actor_email}
    events = db.query(Event).filter(Event.organizer_id == organizer_id, Event.deleted_at.is_(None)).all()
    for event in events:
        details = archive(db, event, actor, change.reason)
        db.flush()
        record(actor, "event.delete", "event", event.id, change.reason, {**details, "via": "account deleted"})
    db.commit()
    _cache_invalidate()
    return {"archived": len(events)}
