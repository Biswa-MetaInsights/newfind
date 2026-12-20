"""Admin console: accounts. Reached only through the gateway's `/auth/admin/*`
check, which re-reads the caller's role from this database on every call.

Suspending is the console's "remove a user": it blocks sign-in and ends every
open session at once (token version bump), and it can be undone. Nothing here
erases data. Admin accounts can't be suspended from the console; they are
managed only with backend/scripts/grant_admin.py on the host.
"""
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user_credentials import UserCredentials, UserRole
from backend.shared.admin import Justified, admin, record

router = APIRouter(prefix="/auth/admin", tags=["Admin"])


def account(user: UserCredentials) -> dict:
    return {"id": str(user.id), "email": user.email, "role": user.role.value, "is_active": bool(user.is_active),
            "is_verified": bool(user.is_verified), "created_at": user.created_at.isoformat() if user.created_at else None}


class AccountStatus(Justified):
    action: Literal["suspend", "reactivate"]


@router.get("/users", dependencies=[Depends(admin)])
def list_accounts(q: Optional[str] = Query(None, max_length=200), role: Optional[UserRole] = None,
                  state: Literal["all", "active", "suspended"] = "all",
                  limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    query = db.query(UserCredentials)
    if q: query = query.filter(func.lower(UserCredentials.email).contains(q.strip().lower()))
    if role: query = query.filter(UserCredentials.role == role)
    if state != "all": query = query.filter(UserCredentials.is_active.is_(state == "active"))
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
    active = change.action == "reactivate"
    if bool(user.is_active) == active:
        raise HTTPException(409, "The account is already " + ("active" if active else "suspended"))
    user.is_active = active
    # Ends every open session now, both on suspension and on reactivation.
    user.token_version = (user.token_version or 0) + 1
    db.flush()
    record(claims, "user." + change.action, "user", user.id, change.reason, {"email": user.email})
    db.commit()
    return account(user)
