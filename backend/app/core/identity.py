"""
Identity utilities for user-chosen @username handles and system-generated Unique Member IDs.
- Creative ID format: ZEC-CR-XXXXXX
- Client ID format:   ZEC-CL-XXXXXX
- Admin ID format:    ZEC-AD-XXXXXX
"""
import re
import secrets
from typing import Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import CreativeApplicationStatus, UserRole
from app.models import ClientApplication, CreativeApplication, User

USERNAME_REGEX = re.compile(r"^[a-z0-9][a-z0-9._-]{2,29}$")
RESERVED_USERNAMES = {
    "admin",
    "superadmin",
    "support",
    "zecreatives",
    "ze_creatives",
    "api",
    "system",
    "root",
    "moderator",
    "help",
    "info",
    "official",
}
_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"  # excludes ambiguous 0/O/1/I


def normalize_username(raw: str) -> str:
    return raw.strip().lstrip("@").lower()


def validate_username(raw: str) -> str:
    clean = normalize_username(raw)
    if not USERNAME_REGEX.match(clean):
        raise ValueError(
            "Username must be 3–30 characters, start with a letter or number, and use only lowercase letters, numbers, dots, underscores, or hyphens."
        )
    if clean in RESERVED_USERNAMES:
        raise ValueError("This username is reserved. Please choose another.")
    return clean


async def is_username_available(
    db: AsyncSession,
    username: str,
    exclude_user_id: Optional[UUID] = None,
) -> bool:
    clean = normalize_username(username)

    user_q = select(User.id).where(User.username == clean)
    if exclude_user_id is not None:
        user_q = user_q.where(User.id != exclude_user_id)
    if await db.scalar(user_q):
        return False

    pending_statuses = [
        CreativeApplicationStatus.PENDING,
        CreativeApplicationStatus.UNDER_REVIEW,
        CreativeApplicationStatus.MORE_INFO_REQUESTED,
    ]
    if await db.scalar(
        select(CreativeApplication.id).where(
            CreativeApplication.username == clean,
            CreativeApplication.status.in_(pending_statuses),
        )
    ):
        return False

    if await db.scalar(
        select(ClientApplication.id).where(
            ClientApplication.username == clean,
            ClientApplication.status.in_(pending_statuses),
        )
    ):
        return False

    return True


async def generate_unique_member_id(db: AsyncSession, role: UserRole) -> str:
    prefix_map = {
        UserRole.CREATIVE: "ZEC-CR",
        UserRole.CLIENT: "ZEC-CL",
        UserRole.ADMIN: "ZEC-AD",
        UserRole.SUPER_ADMIN: "ZEC-AD",
    }
    prefix = prefix_map.get(role, "ZEC-ID")
    for _ in range(30):
        code = "".join(secrets.choice(_ID_ALPHABET) for _ in range(6))
        candidate = f"{prefix}-{code}"
        exists = await db.scalar(select(User.id).where(User.member_id == candidate))
        if not exists:
            return candidate
    raise RuntimeError("Could not generate a unique member ID.")


async def ensure_unique_username(
    db: AsyncSession,
    preferred: Optional[str],
    first_name: str,
    last_name: str,
    email: str,
    exclude_user_id: Optional[UUID] = None,
) -> str:
    if preferred:
        try:
            clean_pref = validate_username(preferred)
            # Check User table directly (allow matching own pending app!)
            user_q = select(User.id).where(User.username == clean_pref)
            if exclude_user_id is not None:
                user_q = user_q.where(User.id != exclude_user_id)
            if not await db.scalar(user_q):
                return clean_pref
        except ValueError:
            pass

    raw_base = f"{first_name}{last_name}".strip() or email.split("@")[0]
    base = re.sub(r"[^a-z0-9._-]", "", raw_base.lower())
    if len(base) < 3 or not base[0].isalnum():
        base = f"ze_{base}"[:20]
    base = base[:24]

    candidate = base
    for counter in range(0, 1000):
        if counter > 0:
            candidate = f"{base[:24]}{counter}"
        if candidate in RESERVED_USERNAMES:
            continue
        user_q = select(User.id).where(User.username == candidate)
        if exclude_user_id is not None:
            user_q = user_q.where(User.id != exclude_user_id)
        if not await db.scalar(user_q):
            return candidate
    return f"ze_{secrets.token_hex(4)}"
