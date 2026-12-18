from uuid import UUID
from typing import Optional, List
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.orm import joinedload, selectinload

from app.core.deps import DBSession, ActiveUser
from app.core.enums import NotificationType
from app.core.moderation import assert_no_contact_info
from app.models import Conversation, ConversationParticipant, Message, Notification, User

router = APIRouter()


class SendMessageRequest(BaseModel):
    content: str
    attachments: Optional[list] = None


class CreateConversationRequest(BaseModel):
    recipient_user_id: UUID
    subject: Optional[str] = None
    initial_message: str


@router.get("/conversations")
async def list_my_conversations(db: DBSession, current_user: ActiveUser):
    # Find all conversations current user participates in
    res = await db.execute(
        select(Conversation)
        .join(ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id)
        .where(ConversationParticipant.user_id == current_user.id)
        .options(
            selectinload(Conversation.participants).joinedload(ConversationParticipant.user),
            selectinload(Conversation.messages),
        )
        .order_by(Conversation.last_message_at.desc().nullslast(), Conversation.created_at.desc())
    )
    convos = res.scalars().all()

    items = []
    for c in convos:
        # Find the current user and other participant
        my_part = next((p for p in c.participants if p.user_id == current_user.id), None)
        other_part = next((p for p in c.participants if p.user_id != current_user.id), None)
        valid_msgs = sorted(
            [m for m in (c.messages or []) if m.deleted_at is None],
            key=lambda m: m.created_at or datetime.min.replace(tzinfo=timezone.utc),
        )
        last_msg = valid_msgs[-1] if valid_msgs else None
        unread_count = sum(
            1
            for m in valid_msgs
            if m.sender_id != current_user.id
            and (
                my_part is None
                or my_part.last_read_at is None
                or (m.created_at is not None and m.created_at > my_part.last_read_at)
            )
        )
        items.append({
            "id": str(c.id),
            "subject": c.subject,
            "last_message_at": c.last_message_at.isoformat() if c.last_message_at else None,
            "last_message": last_msg.content if last_msg else None,
            "unread_count": unread_count,
            "other_participant": {
                "id": str(other_part.user.id),
                "name": f"{other_part.user.first_name} {other_part.user.last_name}",
                "avatar_url": other_part.user.avatar_url,
                "role": other_part.user.role.value if hasattr(other_part.user.role, "value") else str(other_part.user.role),
            } if other_part and other_part.user else None,
        })

    return items


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
async def create_conversation(payload: CreateConversationRequest, db: DBSession, current_user: ActiveUser):
    if payload.recipient_user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot start a conversation with yourself.",
        )

    clean_msg = (payload.initial_message or "").strip()
    if not clean_msg:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message cannot be empty.",
        )

    assert_no_contact_info(clean_msg, current_user.role)
    assert_no_contact_info(payload.subject, current_user.role)

    now = datetime.now(timezone.utc)

    # Reuse an existing 1-on-1 conversation between these two users if one exists
    my_conv_ids_subq = (
        select(ConversationParticipant.conversation_id)
        .where(ConversationParticipant.user_id == current_user.id)
    )
    existing_res = await db.execute(
        select(Conversation)
        .join(ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id)
        .where(
            Conversation.id.in_(my_conv_ids_subq),
            ConversationParticipant.user_id == payload.recipient_user_id,
        )
        .order_by(Conversation.last_message_at.desc().nullslast(), Conversation.created_at.desc())
        .limit(1)
    )
    existing_conv = existing_res.scalar_one_or_none()

    if existing_conv:
        conv = existing_conv
        conv.last_message_at = now
        if payload.subject and not conv.subject:
            conv.subject = payload.subject
        await db.execute(
            update(ConversationParticipant)
            .where(
                ConversationParticipant.conversation_id == conv.id,
                ConversationParticipant.user_id == current_user.id,
            )
            .values(last_read_at=now)
        )
    else:
        conv = Conversation(subject=payload.subject, last_message_at=now)
        db.add(conv)
        await db.flush()

        p1 = ConversationParticipant(conversation_id=conv.id, user_id=current_user.id, last_read_at=now)
        p2 = ConversationParticipant(conversation_id=conv.id, user_id=payload.recipient_user_id)
        db.add_all([p1, p2])

    msg = Message(
        conversation_id=conv.id,
        sender_id=current_user.id,
        content=clean_msg,
    )
    db.add(msg)

    sender_name = f"{current_user.first_name} {current_user.last_name}".strip() or current_user.email
    db.add(
        Notification(
            user_id=payload.recipient_user_id,
            type=NotificationType.NEW_MESSAGE,
            title=f"New message from {sender_name}",
            message=clean_msg[:160],
            data={
                "conversation_id": str(conv.id),
                "sender_id": str(current_user.id),
            },
        )
    )
    await db.flush()

    return {"message": "Message sent.", "conversation_id": str(conv.id)}


@router.get("/conversations/{conversation_id}/messages")
async def get_messages(conversation_id: UUID, db: DBSession, current_user: ActiveUser):
    # Verify participant
    part_res = await db.execute(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == current_user.id,
        )
    )
    part = part_res.scalar_one_or_none()
    if not part:
        raise HTTPException(status_code=403, detail="Not authorized to view this conversation.")

    # Mark as read
    part.last_read_at = datetime.now(timezone.utc)

    res = await db.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id, Message.deleted_at.is_(None))
        .options(joinedload(Message.sender))
        .order_by(Message.created_at.asc())
    )
    msgs = res.scalars().all()

    return [
        {
            "id": str(m.id),
            "sender_id": str(m.sender_id),
            "sender_name": f"{m.sender.first_name} {m.sender.last_name}" if m.sender else "",
            "content": m.content,
            "created_at": m.created_at.isoformat() if m.created_at else None,
            "is_me": m.sender_id == current_user.id,
        }
        for m in msgs
    ]


@router.post("/conversations/{conversation_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(conversation_id: UUID, payload: SendMessageRequest, db: DBSession, current_user: ActiveUser):
    part_res = await db.execute(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == current_user.id,
        )
    )
    my_part = part_res.scalar_one_or_none()
    if not my_part:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation.")

    clean_content = (payload.content or "").strip()
    if not clean_content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message cannot be empty.",
        )

    assert_no_contact_info(clean_content, current_user.role)

    now = datetime.now(timezone.utc)
    my_part.last_read_at = now
    msg = Message(
        conversation_id=conversation_id,
        sender_id=current_user.id,
        content=clean_content,
        attachments=payload.attachments,
    )
    db.add(msg)

    # Update conversation last_message_at
    await db.execute(
        update(Conversation).where(Conversation.id == conversation_id).values(last_message_at=now)
    )

    # Notify other participants in the conversation
    other_parts_res = await db.execute(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id != current_user.id,
        )
    )
    sender_name = f"{current_user.first_name} {current_user.last_name}".strip() or current_user.email
    for other in other_parts_res.scalars().all():
        db.add(
            Notification(
                user_id=other.user_id,
                type=NotificationType.NEW_MESSAGE,
                title=f"New message from {sender_name}",
                message=clean_content[:160],
                data={
                    "conversation_id": str(conversation_id),
                    "sender_id": str(current_user.id),
                },
            )
        )

    await db.flush()

    return {
        "id": str(msg.id),
        "sender_id": str(msg.sender_id),
        "content": msg.content,
        "created_at": msg.created_at.isoformat(),
    }
