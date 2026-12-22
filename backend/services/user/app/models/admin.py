"""Admin console storage: the audit log and the editable site content (CMS)."""
import datetime
import uuid

from sqlalchemy import JSON, Column, DateTime, Integer, String, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.types import Uuid

Base = declarative_base()


class AdminAction(Base):
    """One row per admin change, anywhere in the platform. Append-only: no
    endpoint updates or deletes these rows."""
    __tablename__ = "admin_actions"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True, nullable=False)
    actor_id = Column(Uuid(as_uuid=True), index=True, nullable=False)
    actor_email = Column(String(255), nullable=False, default="")
    action = Column(String(60), nullable=False)
    target_type = Column(String(30), index=True, nullable=False)
    target_id = Column(String(100), index=True, nullable=False)
    reason = Column(Text, nullable=False)
    details = Column(JSON, nullable=False, default=dict)


class SiteContent(Base):
    """The live value of one editable content slot (see app/api/admin_endpoints.SLOTS)."""
    __tablename__ = "site_content"

    key = Column(String(60), primary_key=True)
    value = Column(JSON, nullable=False)
    version = Column(Integer, nullable=False, default=1)
    updated_by = Column(String(255), nullable=False, default="")
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)


class SiteContentVersion(Base):
    """Every value a slot has ever had, so an admin can see and restore history."""
    __tablename__ = "site_content_versions"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    key = Column(String(60), index=True, nullable=False)
    version = Column(Integer, nullable=False)
    value = Column(JSON, nullable=False)
    updated_by = Column(String(255), nullable=False, default="")
    reason = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
