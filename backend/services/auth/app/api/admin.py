"""Admin console: accounts. Reached only through the gateway's `/auth/admin/*`
check, which re-reads the caller's role from this database on every call.

Two ways to take an account off the platform, both reversible:
  · suspend    — temporary: sign-in blocked, every session ended at once.
  · delete     — ARCHIVE: the row is kept and marked deleted, sign-in blocked,
                 sessions ended, and every event the account organises is
                 archived too (cancelled, with ticket holders emailed) by the
                 event service. Restore brings the account back; its events stay
                 archived and can be restored one by one from the Events list.
Nothing here erases data. Admin accounts and your own can't be changed from the
console; admins are managed only with backend/scripts/grant_admin.py.
"""
import datetime
import os
from typing import Literal, Optional
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user_credentials import UserCredentials, UserRole
from backend.shared.admin import Justified, admin, record

router = APIRouter(prefix="/auth/admin", tags=["Admin"])


def state_of(user: UserCredentials) -> str:
    return "deleted" if user.deleted_at else "active" if user.is_active else "suspended"


def account(user: UserCredentials) -> dict:
    return {"id": str(user.id), "email": user.email, "role": user.role.value, "state": state_of(user),
            "is_active": bool(user.is_active), "is_verified": bool(user.is_verified),
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "deleted_at": user.deleted_at.isoformat() if user.deleted_at else None}


class AccountStatus(Justified):
    action: Literal["suspend", "reactivate", "delete", "restore"]


# Which state each action needs to start from, and where it leaves the account.
TRANSITIONS = {"suspend": ("active", "suspended"), "reactivate": ("suspended", "active"),
               "delete": ("active|suspended", "deleted"), "restore": ("deleted", "active")}


def archive_events(user: UserCredentials, claims: dict, reason: str) -> int:
    try:
        response = httpx.post(f"{os.environ['EVENT_SERVICE_URL']}/events/internal/organizer/{user.id}/archive",
                              json={"reason": reason, "actor_id": claims["sub"], "actor_email": claims.get("email", "")},
                              headers={"X-Internal-Key": os.environ["INTERNAL_API_KEY"]}, timeout=30)
        response.raise_for_status()
        return int(response.json().get("archived", 0))
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(503, "Couldn't archive this account's events, so the account wasn't deleted. Try again shortly.")


@router.get("/users", dependencies=[Depends(admin)])
def list_accounts(q: Optional[str] = Query(None, max_length=200), role: Optional[UserRole] = None,
                  state: Literal["all", "active", "suspended", "deleted"] = "all",
                  limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    query = db.query(UserCredentials)
    if q: query = query.filter(func.lower(UserCredentials.email).contains(q.strip().lower()))
    if role: query = query.filter(UserCredentials.role == role)
    if state == "deleted": query = query.filter(UserCredentials.deleted_at.is_not(None))
    if state in ("active", "suspended"):
        query = query.filter(UserCredentials.deleted_at.is_(None), UserCredentials.is_active.is_(state == "active"))
    total = query.count()
    rows = query.order_by(UserCredentials.created_at.desc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [account(row) for row in rows]}


@router.get("/users/{user_id}", dependencies=[Depends(admin)])
def get_account(user_id: UUID, db: Session = Depends(get_db)):
    user = db.get(UserCredentials, user_id)
    if not user:
        raise HTTPException(404, "Account not found")
    return account(user)


@router.post("/users/{user_id}/status")
def set_account_status(user_id: UUID, change: AccountStatus, claims=Depends(admin), db: Session = Depends(get_db)):
    user = db.get(UserCredentials, user_id)
    if not user:
        raise HTTPException(404, "Account not found")
    if str(user.id) == claims["sub"]:
        raise HTTPException(409, "You can't change your own account here")
    if user.role == UserRole.ADMIN:
        raise HTTPException(409, "Admin accounts are managed on the server, not in the console")
    start, end = TRANSITIONS[change.action]
    if state_of(user) not in start.split("|"):
        raise HTTPException(409, f"The account is {state_of(user)}, so it can't be {change.action}d")
    details = {"email": user.email, "from": state_of(user)}
    if change.action == "delete":
        # Events first: if that fails nothing has changed, and a retry is safe
        # because the event service skips events it already archived.
        details["events_archived"] = archive_events(user, claims, change.reason)
        user.deleted_at = datetime.datetime.utcnow()
    if change.action == "restore":
        user.deleted_at = None
    user.is_active = end == "active"
    # Ends every open session now, whichever way the account moves.
    user.token_version = (user.token_version or 0) + 1
    db.flush()
    record(claims, "user." + change.action, "user", user.id, change.reason, details)
    db.commit()
    return account(user)
