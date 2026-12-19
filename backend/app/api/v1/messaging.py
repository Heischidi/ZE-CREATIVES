from uuid import UUID
from typing import Optional, List
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select, update, func
from sqlalchemy.orm import joinedload, selectinload

from app.core.deps import DBSession, ActiveUser, SuperAdminUser
from app.core.enums import NotificationType, AuditAction
from app.core.moderation import assert_no_contact_info
from app.models import (
    AdminAuditLog,
    Conversation,
    ConversationParticipant,
    Message,
    Notification,
    ProjectAgreement,
    User,
)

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


# ─── Super Admin Platform-Wide Messaging Oversight ────────────────────────────

def _serialize_participant_admin(u: Optional[User]) -> Optional[dict]:
    if not u:
        return None
    return {
        "id": str(u.id),
        "name": f"{u.first_name} {u.last_name}".strip() or u.email,
        "email": u.email,
        "username": u.username,
        "member_id": u.member_id,
        "role": u.role.value if hasattr(u.role, "value") else str(u.role),
        "avatar_url": u.avatar_url,
    }


@router.get("/admin/conversations")
async def super_admin_list_all_conversations(
    db: DBSession,
    super_admin: SuperAdminUser,
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
):
    """Super Admin read-only access to every conversation on Zë Creatives."""
    res = await db.execute(
        select(Conversation)
        .options(
            selectinload(Conversation.participants).joinedload(ConversationParticipant.user),
            selectinload(Conversation.messages).joinedload(Message.sender),
        )
        .order_by(Conversation.last_message_at.desc().nullslast(), Conversation.created_at.desc())
        .limit(limit)
    )
    convos = list(res.unique().scalars().all())

    # Global real totals
    total_conversations = await db.scalar(select(func.count(Conversation.id))) or 0
    total_messages = await db.scalar(select(func.count(Message.id))) or 0
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    active_today = (
        await db.scalar(
            select(func.count(Message.id)).where(Message.created_at >= today_start)
        )
        or 0
    )

    # Latest agreement status per conversation
    conv_ids = [c.id for c in convos]
    agreement_status_map: dict[UUID, str] = {}
    if conv_ids:
        ag_res = await db.execute(
            select(ProjectAgreement.conversation_id, ProjectAgreement.status)
            .where(ProjectAgreement.conversation_id.in_(conv_ids))
            .order_by(ProjectAgreement.created_at.desc())
        )
        for cid, st in ag_res.all():
            if cid not in agreement_status_map:
                agreement_status_map[cid] = st

    q = (search or "").strip().lower()
    items = []
    for c in convos:
        participants = [
            _serialize_participant_admin(p.user)
            for p in (c.participants or [])
            if p.user
        ]
        all_msgs = sorted(
            list(c.messages or []),
            key=lambda m: m.created_at or datetime.min.replace(tzinfo=timezone.utc),
        )
        if q:
            hay_subject = (c.subject or "").lower()
            hay_parts = " ".join(
                f"{p['name']} {p['email']} {p['username'] or ''} {p['role']}"
                for p in participants
                if p
            ).lower()
            hay_msgs = " ".join((m.content or "") for m in all_msgs).lower()
            if q not in hay_subject and q not in hay_parts and q not in hay_msgs:
                continue

        last_msg = all_msgs[-1] if all_msgs else None
        items.append({
            "id": str(c.id),
            "subject": c.subject,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "last_message_at": c.last_message_at.isoformat() if c.last_message_at else None,
            "message_count": len(all_msgs),
            "agreement_status": agreement_status_map.get(c.id),
            "participants": [p for p in participants if p],
            "last_message": {
                "content": last_msg.content,
                "sender_name": (
                    f"{last_msg.sender.first_name} {last_msg.sender.last_name}".strip()
                    if last_msg.sender
                    else "User"
                ),
                "sender_role": (
                    last_msg.sender.role.value
                    if last_msg.sender and hasattr(last_msg.sender.role, "value")
                    else str(last_msg.sender.role)
                    if last_msg.sender
                    else ""
                ),
                "created_at": last_msg.created_at.isoformat() if last_msg.created_at else None,
                "is_deleted": last_msg.deleted_at is not None,
            } if last_msg else None,
        })

    return {
        "summary": {
            "total_conversations": int(total_conversations),
            "total_messages": int(total_messages),
            "active_today": int(active_today),
        },
        "items": items,
    }


@router.get("/admin/conversations/{conversation_id}/messages")
async def super_admin_get_conversation_messages(
    conversation_id: UUID,
    db: DBSession,
    super_admin: SuperAdminUser,
):
    """Super Admin read-only transcript of a conversation (does NOT mark users' messages read)."""
    conv_res = await db.execute(
        select(Conversation)
        .options(selectinload(Conversation.participants).joinedload(ConversationParticipant.user))
        .where(Conversation.id == conversation_id)
    )
    conv = conv_res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    msg_res = await db.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .options(joinedload(Message.sender))
        .order_by(Message.created_at.asc())
    )
    msgs = msg_res.scalars().all()

    return {
        "conversation": {
            "id": str(conv.id),
            "subject": conv.subject,
            "created_at": conv.created_at.isoformat() if conv.created_at else None,
            "last_message_at": conv.last_message_at.isoformat() if conv.last_message_at else None,
            "participants": [
                _serialize_participant_admin(p.user)
                for p in (conv.participants or [])
                if p.user
            ],
        },
        "messages": [
            {
                "id": str(m.id),
                "sender_id": str(m.sender_id),
                "sender_name": (
                    f"{m.sender.first_name} {m.sender.last_name}".strip() or m.sender.email
                    if m.sender
                    else "Unknown User"
                ),
                "sender_email": m.sender.email if m.sender else "",
                "sender_username": m.sender.username if m.sender else None,
                "sender_role": (
                    m.sender.role.value
                    if m.sender and hasattr(m.sender.role, "value")
                    else str(m.sender.role)
                    if m.sender
                    else ""
                ),
                "content": m.content,
                "attachments": m.attachments or [],
                "created_at": m.created_at.isoformat() if m.created_at else None,
                "is_deleted": m.deleted_at is not None,
                "deleted_at": m.deleted_at.isoformat() if m.deleted_at else None,
            }
            for m in msgs
        ],
    }


@router.get("/admin/messages")
async def super_admin_list_all_messages(
    db: DBSession,
    super_admin: SuperAdminUser,
    search: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    limit: int = Query(150, ge=1, le=500),
):
    """Super Admin global chronological feed of every single message sent across the platform."""
    res = await db.execute(
        select(Message)
        .options(
            joinedload(Message.sender),
            joinedload(Message.conversation)
            .selectinload(Conversation.participants)
            .joinedload(ConversationParticipant.user),
        )
        .order_by(Message.created_at.desc())
        .limit(limit)
    )
    msgs = list(res.unique().scalars().all())
    total = await db.scalar(select(func.count(Message.id))) or 0

    q = (search or "").strip().lower()
    role_filter = (role or "").strip().lower()
    items = []
    for m in msgs:
        sender = _serialize_participant_admin(m.sender)
        sender_role = (sender["role"] if sender else "").lower()
        if role_filter in ("client", "creative") and sender_role != role_filter:
            continue

        recipients = [
            _serialize_participant_admin(p.user)
            for p in (m.conversation.participants if m.conversation else [])
            if p.user and p.user_id != m.sender_id
        ]
        recipients = [r for r in recipients if r]
        subject = m.conversation.subject if m.conversation else None

        if q:
            hay = " ".join(
                [
                    m.content or "",
                    subject or "",
                    sender["name"] if sender else "",
                    sender["email"] if sender else "",
                    *[f"{r['name']} {r['email']}" for r in recipients],
                ]
            ).lower()
            if q not in hay:
                continue

        items.append({
            "id": str(m.id),
            "conversation_id": str(m.conversation_id),
            "conversation_subject": subject,
            "sender": sender,
            "recipients": recipients,
            "content": m.content,
            "created_at": m.created_at.isoformat() if m.created_at else None,
            "is_deleted": m.deleted_at is not None,
        })

    return {"total": int(total), "items": items}


@router.delete("/admin/messages/{message_id}")
async def super_admin_delete_message(
    message_id: UUID,
    db: DBSession,
    super_admin: SuperAdminUser,
):
    """Super Admin soft-delete a message for moderation and record an audit log."""
    msg = await db.get(Message, message_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found.")
    if msg.deleted_at is None:
        msg.deleted_at = datetime.now(timezone.utc)
        db.add(
            AdminAuditLog(
                admin_id=super_admin.id,
                action=AuditAction.SETTINGS_UPDATED,
                target_user_id=msg.sender_id,
                target_resource_type="message",
                target_resource_id=str(msg.id),
                description=f"Super Admin removed message in conversation {msg.conversation_id} during moderation.",
            )
        )
        await db.flush()
    return {"message": "Message removed for moderation.", "id": str(msg.id)}
