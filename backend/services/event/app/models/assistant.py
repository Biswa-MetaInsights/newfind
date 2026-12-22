"""Event assistant conversation turns, kept on the server.

The model only ever sees history read from here, never history sent by the
browser, so a caller cannot forge earlier "assistant" turns (issue #38).
"""
import datetime
import uuid

from sqlalchemy import Column, DateTime, Index, String, Text
from sqlalchemy.types import Uuid

from app.models.event import Base


class AssistantTurn(Base):
    __tablename__ = "event_assistant_turns"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id = Column(Uuid(as_uuid=True), nullable=False)
    user_id = Column(Uuid(as_uuid=True), nullable=False)
    role = Column(String(16), nullable=False)  # "user" | "assistant"
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)

    __table_args__ = (
        Index("ix_assistant_turns_conversation", "event_id", "user_id", "created_at"),
        Index("ix_assistant_turns_user_time", "user_id", "created_at"),
    )
