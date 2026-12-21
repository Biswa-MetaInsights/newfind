"""Admin console: audit log and site content (CMS). Reached only through the
gateway's `/user/admin/*` check, which re-reads the role from the auth database.

The CMS edits CONTENT, never styling: each slot has a fixed shape with length
limits that keep the copy inside the layouts it renders into (the hero headline
limit is the HeroCarousel measurement). Colours, fonts and layout stay in code.
"""
import datetime
import re
from typing import Annotated, Any, List, Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, field_validator
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.admin import AdminAction, SiteContent, SiteContentVersion
from backend.shared.admin import Justified, admin
from backend.shared.security import internal

router = APIRouter(prefix="/users", tags=["Admin"])

Text = lambda n: Annotated[str, StringConstraints(strip_whitespace=True, max_length=n)]  # noqa: E731
LINK = re.compile(r"^(/[^\s]*|https://[^\s]+)$")


def link(value: str) -> str:
    if value and not LINK.match(value):
        raise ValueError("Links must be a site path starting with / or an https:// address")
    return value


class Slot(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Announcement(Slot):
    enabled: bool = False
    message: Text(160) = ""
    link_label: Text(30) = ""
    link_href: Text(300) = ""
    tone: Literal["info", "warning"] = "info"

    @field_validator("link_href")
    @classmethod
    def _href(cls, value: str) -> str:
        return link(value)


class HomeHero(Slot):
    # ≤26 characters per line: the longest turn that fits the hero's 600px block
    # (see the measurement note on MODES in HeroCarousel.tsx).
    headline: Annotated[List[Text(26)], Field(min_length=1, max_length=3)]
    bold: Text(40) = ""
    text: Text(80) = ""
    # Used instead of `text` once the live event count is known; must hold {count}.
    text_with_count: Text(80) = ""

    @field_validator("text_with_count")
    @classmethod
    def _count(cls, value: str) -> str:
        if value and "{count}" not in value:
            raise ValueError("Include {count} where the number of events goes, or leave it empty")
        return value


class FeaturedEvents(Slot):
    enabled: bool = False
    title: Text(40) = "Featured events"
    event_ids: Annotated[List[UUID], Field(max_length=12)] = []


class Footer(Slot):
    tagline: Text(140)
    x_url: Text(300) = ""
    instagram_url: Text(300) = ""
    linkedin_url: Text(300) = ""

    @field_validator("x_url", "instagram_url", "linkedin_url")
    @classmethod
    def _links(cls, value: str) -> str:
        return link(value)


class Page(Slot):
    title: Text(80)
    body: Text(20000)


SLOTS: dict[str, type[Slot]] = {
    "announcement": Announcement,
    "home_hero": HomeHero,
    "featured_events": FeaturedEvents,
    "footer": Footer,
    "page_about": Page,
    "page_help": Page,
}


class ContentChange(Justified):
    value: dict[str, Any]


class AuditEntry(BaseModel):
    actor_id: UUID
    actor_email: str = Field("", max_length=255)
    action: str = Field(max_length=60)
    target_type: str = Field(max_length=30)
    target_id: str = Field(max_length=100)
    reason: str = Field(min_length=10, max_length=1000)
    details: dict[str, Any] = {}


def audit_row(row: AdminAction) -> dict:
    return {"id": str(row.id), "created_at": row.created_at.isoformat(), "actor_id": str(row.actor_id),
            "actor_email": row.actor_email, "action": row.action, "target_type": row.target_type,
            "target_id": row.target_id, "reason": row.reason, "details": row.details or {}}


def log(db: Session, claims: dict, action: str, target_type: str, target_id: str, reason: str, details=None):
    """Same-database audit write for actions the user service performs itself;
    it commits together with the change."""
    db.add(AdminAction(actor_id=UUID(claims["sub"]), actor_email=claims.get("email", ""), action=action,
                       target_type=target_type, target_id=str(target_id), reason=reason, details=details or {}))


# ── Audit log ────────────────────────────────────────────────────────────────

@router.post("/internal/audit", status_code=201, dependencies=[Depends(internal)])
def write_audit(entry: AuditEntry, db: Session = Depends(get_db)):
    row = AdminAction(**entry.model_dump())
    db.add(row)
    db.commit()
    return {"id": str(row.id)}


@router.get("/admin/audit", dependencies=[Depends(admin)])
def read_audit(target_type: Optional[str] = Query(None, max_length=30), target_id: Optional[str] = Query(None, max_length=100),
               limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    query = db.query(AdminAction)
    if target_type: query = query.filter(AdminAction.target_type == target_type)
    if target_id: query = query.filter(AdminAction.target_id == target_id)
    rows = query.order_by(AdminAction.created_at.desc()).offset(offset).limit(limit).all()
    return [audit_row(row) for row in rows]


# ── Site content (CMS) ───────────────────────────────────────────────────────

@router.get("/content")
def public_content(db: Session = Depends(get_db)):
    """Public: every slot an admin has set. Unset slots are absent, and the site
    falls back to the copy built into the code."""
    return {row.key: row.value for row in db.query(SiteContent).all() if row.key in SLOTS}


@router.get("/admin/content", dependencies=[Depends(admin)])
def admin_content(db: Session = Depends(get_db)):
    rows = {row.key: row for row in db.query(SiteContent).all()}
    return [{"key": key, "value": rows[key].value if key in rows else None,
             "version": rows[key].version if key in rows else 0,
             "updated_by": rows[key].updated_by if key in rows else "",
             "updated_at": rows[key].updated_at.isoformat() if key in rows else None} for key in SLOTS]


@router.put("/admin/content/{key}")
def save_content(key: str, change: ContentChange, claims=Depends(admin), db: Session = Depends(get_db)):
    if key not in SLOTS:
        raise HTTPException(404, "Unknown content slot")
    try:
        value = SLOTS[key].model_validate(change.value).model_dump(mode="json")
    except ValidationError as error:
        problem = error.errors()[0]
        raise HTTPException(422, f"{'.'.join(map(str, problem['loc'])) or key}: {problem['msg']}")
    row = db.get(SiteContent, key)
    who = claims.get("email", "") or claims["sub"]
    if row is None:
        row = SiteContent(key=key, value=value, version=1, updated_by=who)
        db.add(row)
    else:
        row.value, row.version, row.updated_by = value, row.version + 1, who
        row.updated_at = datetime.datetime.utcnow()
    db.add(SiteContentVersion(key=key, version=row.version, value=value, updated_by=who, reason=change.reason))
    log(db, claims, "content.update", "content", key, change.reason, {"version": row.version})
    db.commit()
    return {"key": key, "value": row.value, "version": row.version}


@router.get("/admin/content/{key}/history", dependencies=[Depends(admin)])
def content_history(key: str, db: Session = Depends(get_db)):
    if key not in SLOTS:
        raise HTTPException(404, "Unknown content slot")
    rows = db.query(SiteContentVersion).filter(SiteContentVersion.key == key) \
        .order_by(SiteContentVersion.version.desc()).limit(50).all()
    return [{"version": r.version, "value": r.value, "updated_by": r.updated_by, "reason": r.reason,
             "created_at": r.created_at.isoformat()} for r in rows]
