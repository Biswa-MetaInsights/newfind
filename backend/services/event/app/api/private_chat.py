"""Private, event-scoped conversations between one attendee and the organiser.

New tables deliberately do not expose or reclassify historical shared-room posts.
"""
from datetime import datetime
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Column, DateTime, String, Text, UniqueConstraint, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.types import Uuid

from app.api.workspace import event_or_404, participant_ids, service_get
from app.db.session import get_db
from app.models.event import Base, Event
from backend.shared.security import identity

router = APIRouter(prefix='/events', tags=['Private messages'])


class Conversation(Base):
    __tablename__ = 'event_private_conversations'
    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    event_id = Column(Uuid(as_uuid=True), index=True, nullable=False)
    organizer_id = Column(Uuid(as_uuid=True), index=True, nullable=False)
    attendee_id = Column(Uuid(as_uuid=True), index=True, nullable=False)
    organizer_name = Column(String(200), nullable=False)
    attendee_name = Column(String(200), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    __table_args__ = (UniqueConstraint('event_id', 'attendee_id'),)


class PrivateMessage(Base):
    __tablename__ = 'event_private_messages'
    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    conversation_id = Column(Uuid(as_uuid=True), index=True, nullable=False)
    sender_id = Column(Uuid(as_uuid=True), nullable=False)
    name = Column(String(200), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class PrivateRead(Base):
    __tablename__ = 'event_private_reads'
    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    conversation_id = Column(Uuid(as_uuid=True), nullable=False)
    user_id = Column(Uuid(as_uuid=True), nullable=False)
    read_at = Column(DateTime, nullable=False)
    __table_args__ = (UniqueConstraint('conversation_id', 'user_id'),)


class StartInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    attendee_id: UUID | None = None


class MessageInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    request_id: UUID
    content: str = Field(min_length=1, max_length=4000)


def allowed(db, conversation_id, claims):
    row = db.get(Conversation, conversation_id)
    # Conceal both existence and contents from every third party, including admins.
    if not row or claims['sub'] not in {str(row.organizer_id), str(row.attendee_id)}:
        raise HTTPException(404, 'Conversation not found')
    event = event_or_404(db, row.event_id)
    if event.organizer_id != row.organizer_id:
        raise HTTPException(404, 'Conversation not found')
    return row


def room_out(db, row, claims, event):
    user = UUID(claims['sub'])
    last = db.query(PrivateRead).filter_by(conversation_id=row.id, user_id=user).first()
    unread = db.query(PrivateMessage).filter(PrivateMessage.conversation_id == row.id,
                                           PrivateMessage.sender_id != user)
    if last:
        unread = unread.filter(PrivateMessage.created_at > last.read_at)
    owner = user == row.organizer_id
    return {'id': str(row.id), 'event_id': str(row.event_id), 'name': event.title,
            'participant_name': row.attendee_name if owner else row.organizer_name,
            'organizer': owner, 'unread_count': unread.count()}


@router.get('/rooms')
def rooms(claims=Depends(identity), db: Session = Depends(get_db)):
    user = UUID(claims['sub'])
    rows = db.query(Conversation, Event).join(Event, Event.id == Conversation.event_id).filter(
        or_(Conversation.organizer_id == user, Conversation.attendee_id == user),
        Event.deleted_at.is_(None), Event.organizer_id == Conversation.organizer_id,
    ).order_by(Conversation.created_at.desc()).all()
    return [room_out(db, row, claims, event) for row, event in rows]


@router.post('/{event_id}/conversations')
def start_conversation(event_id: UUID, data: StartInput, claims=Depends(identity), db: Session = Depends(get_db)):
    event = event_or_404(db, event_id)
    user = UUID(claims['sub'])
    if user == event.organizer_id:
        if not data.attendee_id or data.attendee_id == user:
            raise HTTPException(422, 'Choose an attendee to message')
        attendee = data.attendee_id
    else:
        if data.attendee_id and data.attendee_id != user:
            raise HTTPException(403, 'You can only open your own conversation')
        attendee = user
    existing = db.query(Conversation).filter_by(event_id=event_id, attendee_id=attendee).first()
    if existing:
        allowed(db, existing.id, claims)
        return room_out(db, existing, claims, event)
    if not any(row['user_id'] == str(attendee) for row in participant_ids(event_id)):
        raise HTTPException(403, 'A ticket for this event is required to message the organiser')
    owner = service_get('USER', '/users/' + str(event.organizer_id))
    guest = service_get('USER', '/users/' + str(attendee))
    row = Conversation(event_id=event_id, organizer_id=event.organizer_id, attendee_id=attendee,
                       organizer_name=owner['full_name'], attendee_name=guest['full_name'])
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        row = db.query(Conversation).filter_by(event_id=event_id, attendee_id=attendee).one()
    return room_out(db, row, claims, event)


@router.get('/conversations/{conversation_id}/messages')
def messages(conversation_id: UUID, before: datetime | None = None,
             limit: int = Query(50, ge=1, le=100), claims=Depends(identity), db: Session = Depends(get_db)):
    room = allowed(db, conversation_id, claims)
    query = db.query(PrivateMessage).filter_by(conversation_id=room.id)
    if before:
        query = query.filter(PrivateMessage.created_at < before)
    rows = query.order_by(PrivateMessage.created_at.desc(), PrivateMessage.id.desc()).limit(limit).all()
    return [{'id': str(row.id), 'sender_id': str(row.sender_id), 'name': row.name, 'content': row.content,
             'is_organizer': row.sender_id == room.organizer_id, 'created_at': row.created_at}
            for row in reversed(rows)]


@router.post('/conversations/{conversation_id}/messages', status_code=201)
def post_message(conversation_id: UUID, data: MessageInput, claims=Depends(identity), db: Session = Depends(get_db)):
    room = allowed(db, conversation_id, claims)
    content = data.content.strip()
    if not content:
        raise HTTPException(422, 'Write a message first')
    user = UUID(claims['sub'])

    def retry(existing):
        if existing and existing.conversation_id == room.id and existing.sender_id == user and existing.content == content:
            return {'id': str(existing.id)}
        raise HTTPException(409, 'Message request already used')

    existing = db.get(PrivateMessage, data.request_id)
    if existing:
        return retry(existing)
    row = PrivateMessage(id=data.request_id, conversation_id=room.id, sender_id=user, content=content,
                         name=room.organizer_name if user == room.organizer_id else room.attendee_name)
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return retry(db.get(PrivateMessage, data.request_id))
    return {'id': str(row.id)}


class ReadInput(BaseModel):
    message_id: UUID


@router.post('/conversations/{conversation_id}/read')
def read_conversation(conversation_id: UUID, data: ReadInput, claims=Depends(identity), db: Session = Depends(get_db)):
    allowed(db, conversation_id, claims)
    message = db.get(PrivateMessage, data.message_id)
    if not message or message.conversation_id != conversation_id:
        raise HTTPException(404, 'Message not found')
    user = UUID(claims['sub'])
    row = db.query(PrivateRead).filter_by(conversation_id=conversation_id, user_id=user).first()
    if not row:
        row = PrivateRead(conversation_id=conversation_id, user_id=user, read_at=message.created_at)
        db.add(row)
    else:
        row.read_at = max(row.read_at, message.created_at)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        row = db.query(PrivateRead).filter_by(conversation_id=conversation_id, user_id=user).one()
        row.read_at = max(row.read_at, message.created_at)
        db.commit()
    return {'ok': True}
