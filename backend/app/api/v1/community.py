"""
Community Write-Ups (Reddit / Substack style essays, discussions, likes, comments).
Open to everyone on Zë Creatives: visitors, pending applicants, verified creatives, clients, and admins.
"""
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core.deps import ActiveUser, DBSession, OptionalUser
from app.core.enums import AccountStatus, AuditAction, UserRole
from app.models import (
    AdminAuditLog,
    CommunityPost,
    CommunityPostComment,
    CommunityPostLike,
    User,
)

router = APIRouter()


class CommunityPostCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=240)
    subtitle: Optional[str] = Field(default=None, max_length=320)
    body: str = Field(..., min_length=10, max_length=25000)
    topic: str = Field(default="Creative Essay", max_length=100)
    tags: Optional[List[str]] = None
    author_name: Optional[str] = Field(default=None, max_length=120)
    author_handle: Optional[str] = Field(default=None, max_length=60)
    author_role: Optional[str] = Field(default=None, max_length=40)


class CommunityPostLikeRequest(BaseModel):
    visitor_id: Optional[str] = Field(default=None, max_length=120)


class CommunityCommentCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=3000)
    author_name: Optional[str] = Field(default=None, max_length=120)
    author_handle: Optional[str] = Field(default=None, max_length=60)
    author_role: Optional[str] = Field(default=None, max_length=40)


def _format_post(
    post: CommunityPost,
    liked_by_me: bool = False,
    current_user: Optional[User] = None,
) -> dict:
    is_admin = bool(
        current_user and current_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN)
    )
    can_delete = bool(
        current_user and (post.author_user_id == current_user.id or is_admin)
    )
    return {
        "id": str(post.id),
        "title": post.title,
        "subtitle": post.subtitle,
        "body": post.body,
        "topic": post.topic,
        "tags": post.tags or [],
        "read_time_minutes": post.read_time_minutes or 1,
        "likes_count": post.likes_count or 0,
        "comments_count": post.comments_count or 0,
        "liked_by_me": liked_by_me,
        "can_delete": can_delete,
        "is_pinned": post.is_pinned,
        "author_user_id": str(post.author_user_id) if post.author_user_id else None,
        "author_name": post.author_name,
        "author_handle": post.author_handle,
        "author_role": post.author_role,
        "author_avatar_url": post.author_avatar_url,
        "is_verified_author": post.is_verified_author,
        "created_at": post.created_at.isoformat() if post.created_at else None,
        "updated_at": post.updated_at.isoformat() if post.updated_at else None,
    }


def _format_comment(
    comment: CommunityPostComment,
    current_user: Optional[User] = None,
) -> dict:
    is_admin = bool(
        current_user and current_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN)
    )
    can_delete = bool(
        current_user and (comment.author_user_id == current_user.id or is_admin)
    )
    return {
        "id": str(comment.id),
        "post_id": str(comment.post_id),
        "author_name": comment.author_name,
        "author_handle": comment.author_handle,
        "author_role": comment.author_role,
        "is_verified_author": comment.is_verified_author,
        "can_delete": can_delete,
        "content": comment.content,
        "created_at": comment.created_at.isoformat() if comment.created_at else None,
    }


def _resolve_visitor_key(
    current_user: Optional[User], visitor_id: Optional[str]
) -> Optional[str]:
    if current_user:
        return f"user:{current_user.id}"
    if visitor_id and visitor_id.strip():
        return f"visitor:{visitor_id.strip()[:100]}"
    return None


@router.get("/posts")
async def list_community_posts(
    db: DBSession,
    current_user: OptionalUser,
    search: Optional[str] = None,
    topic: Optional[str] = None,
    sort: str = Query("latest", pattern="^(latest|top|discussed)$"),
    visitor_id: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    query = select(CommunityPost).where(
        CommunityPost.is_published == True,
        CommunityPost.deleted_at.is_(None),
    )

    if topic and topic.strip() and topic.strip().lower() != "all":
        query = query.where(CommunityPost.topic == topic.strip())

    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.where(
            CommunityPost.title.ilike(q)
            | CommunityPost.subtitle.ilike(q)
            | CommunityPost.body.ilike(q)
            | CommunityPost.author_name.ilike(q)
            | CommunityPost.topic.ilike(q)
        )

    if sort == "top":
        query = query.order_by(
            CommunityPost.is_pinned.desc(),
            CommunityPost.likes_count.desc(),
            CommunityPost.created_at.desc(),
        )
    elif sort == "discussed":
        query = query.order_by(
            CommunityPost.is_pinned.desc(),
            CommunityPost.comments_count.desc(),
            CommunityPost.created_at.desc(),
        )
    else:
        query = query.order_by(
            CommunityPost.is_pinned.desc(),
            CommunityPost.created_at.desc(),
        )

    res = await db.execute(query)
    all_posts = res.scalars().all()
    total = len(all_posts)
    start = (page - 1) * per_page
    paged_posts = all_posts[start:start + per_page]

    visitor_key = _resolve_visitor_key(current_user, visitor_id)
    liked_post_ids = set()
    if visitor_key and paged_posts:
        post_ids = [p.id for p in paged_posts]
        like_res = await db.execute(
            select(CommunityPostLike.post_id).where(
                CommunityPostLike.post_id.in_(post_ids),
                CommunityPostLike.visitor_key == visitor_key,
            )
        )
        liked_post_ids = set(like_res.scalars().all())

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            _format_post(p, liked_by_me=(p.id in liked_post_ids), current_user=current_user)
            for p in paged_posts
        ],
    }


@router.post("/posts", status_code=status.HTTP_201_CREATED)
async def create_community_post(
    payload: CommunityPostCreate,
    db: DBSession,
    current_user: OptionalUser,
):
    title = payload.title.strip()
    body = payload.body.strip()
    if len(title) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a headline of at least 3 characters.",
        )
    if len(body) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please write at least 10 characters in your post body.",
        )

    if current_user:
        author_name = f"{current_user.first_name} {current_user.last_name}".strip() or current_user.email
        author_handle = current_user.username
        author_role = current_user.role.value
        author_avatar_url = current_user.avatar_url
        is_verified = current_user.status == AccountStatus.ACTIVE
        author_user_id = current_user.id
    else:
        raw_name = (payload.author_name or "").strip()
        if not raw_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter your display name to publish your write-up.",
            )
        author_name = raw_name[:120]
        raw_handle = (payload.author_handle or "").strip().lstrip("@").lower()
        author_handle = raw_handle[:60] if raw_handle else None
        author_role = (
            "pending_applicant"
            if payload.author_role == "pending_applicant"
            else "community"
        )
        author_avatar_url = None
        is_verified = False
        author_user_id = None

    clean_tags = [
        t.strip().lstrip("#")[:40]
        for t in (payload.tags or [])
        if isinstance(t, str) and t.strip()
    ][:8]

    word_count = len(body.split())
    read_minutes = max(1, round(word_count / 200))

    post = CommunityPost(
        author_user_id=author_user_id,
        author_name=author_name,
        author_handle=author_handle,
        author_role=author_role,
        author_avatar_url=author_avatar_url,
        is_verified_author=is_verified,
        title=title,
        subtitle=payload.subtitle.strip()[:320] if payload.subtitle and payload.subtitle.strip() else None,
        body=body,
        topic=(payload.topic or "Creative Essay").strip()[:100],
        tags=clean_tags,
        read_time_minutes=read_minutes,
        likes_count=0,
        comments_count=0,
    )
    db.add(post)
    await db.flush()
    await db.refresh(post)
    return _format_post(post, liked_by_me=False, current_user=current_user)


@router.post("/posts/{post_id}/like")
async def toggle_community_post_like(
    post_id: UUID,
    db: DBSession,
    current_user: OptionalUser,
    payload: Optional[CommunityPostLikeRequest] = None,
):
    res = await db.execute(
        select(CommunityPost).where(
            CommunityPost.id == post_id,
            CommunityPost.deleted_at.is_(None),
        )
    )
    post = res.scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    visitor_id = payload.visitor_id if payload else None
    visitor_key = _resolve_visitor_key(current_user, visitor_id)
    if not visitor_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing visitor identifier to toggle like.",
        )

    existing_res = await db.execute(
        select(CommunityPostLike).where(
            CommunityPostLike.post_id == post.id,
            CommunityPostLike.visitor_key == visitor_key,
        )
    )
    existing = existing_res.scalar_one_or_none()
    if existing:
        await db.delete(existing)
        post.likes_count = max(0, (post.likes_count or 0) - 1)
        liked = False
    else:
        db.add(
            CommunityPostLike(
                post_id=post.id,
                user_id=current_user.id if current_user else None,
                visitor_key=visitor_key,
            )
        )
        post.likes_count = (post.likes_count or 0) + 1
        liked = True

    await db.flush()
    return {
        "post_id": str(post.id),
        "liked": liked,
        "likes_count": post.likes_count,
    }


@router.get("/posts/{post_id}/comments")
async def list_community_post_comments(
    post_id: UUID,
    db: DBSession,
    current_user: OptionalUser,
):
    post_res = await db.execute(
        select(CommunityPost.id).where(
            CommunityPost.id == post_id,
            CommunityPost.deleted_at.is_(None),
        )
    )
    if not post_res.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    res = await db.execute(
        select(CommunityPostComment)
        .where(
            CommunityPostComment.post_id == post_id,
            CommunityPostComment.deleted_at.is_(None),
        )
        .order_by(CommunityPostComment.created_at.asc())
    )
    comments = res.scalars().all()
    return {
        "post_id": str(post_id),
        "total": len(comments),
        "items": [_format_comment(c, current_user=current_user) for c in comments],
    }


@router.post("/posts/{post_id}/comments", status_code=status.HTTP_201_CREATED)
async def add_community_post_comment(
    post_id: UUID,
    payload: CommunityCommentCreate,
    db: DBSession,
    current_user: OptionalUser,
):
    post_res = await db.execute(
        select(CommunityPost).where(
            CommunityPost.id == post_id,
            CommunityPost.deleted_at.is_(None),
        )
    )
    post = post_res.scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    content = payload.content.strip()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Comment cannot be empty.",
        )

    if current_user:
        author_name = f"{current_user.first_name} {current_user.last_name}".strip() or current_user.email
        author_handle = current_user.username
        author_role = current_user.role.value
        is_verified = current_user.status == AccountStatus.ACTIVE
        author_user_id = current_user.id
    else:
        raw_name = (payload.author_name or "").strip()
        if not raw_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter your display name to post a comment.",
            )
        author_name = raw_name[:120]
        raw_handle = (payload.author_handle or "").strip().lstrip("@").lower()
        author_handle = raw_handle[:60] if raw_handle else None
        author_role = (
            "pending_applicant"
            if payload.author_role == "pending_applicant"
            else "community"
        )
        is_verified = False
        author_user_id = None

    comment = CommunityPostComment(
        post_id=post.id,
        author_user_id=author_user_id,
        author_name=author_name,
        author_handle=author_handle,
        author_role=author_role,
        is_verified_author=is_verified,
        content=content,
    )
    db.add(comment)
    post.comments_count = (post.comments_count or 0) + 1
    await db.flush()
    await db.refresh(comment)
    return {
        "comment": _format_comment(comment, current_user=current_user),
        "comments_count": post.comments_count,
    }


@router.delete("/posts/{post_id}")
async def delete_community_post(
    post_id: UUID,
    db: DBSession,
    current_user: ActiveUser,
):
    res = await db.execute(
        select(CommunityPost).where(
            CommunityPost.id == post_id,
            CommunityPost.deleted_at.is_(None),
        )
    )
    post = res.scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    is_admin = current_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN)
    if post.author_user_id != current_user.id and not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own posts.",
        )

    post.deleted_at = datetime.now(timezone.utc)
    if is_admin:
        db.add(
            AdminAuditLog(
                admin_id=current_user.id,
                action=AuditAction.SETTINGS_UPDATED,
                target_user_id=post.author_user_id,
                target_resource_type="community_post",
                target_resource_id=str(post.id),
                description=f"[Blog Moderation] Removed blog write-up '{post.title[:100]}' by {post.author_name}.",
            )
        )
    await db.flush()
    return {"deleted": True, "id": str(post.id)}


@router.delete("/posts/{post_id}/comments/{comment_id}")
async def delete_community_post_comment(
    post_id: UUID,
    comment_id: UUID,
    db: DBSession,
    current_user: ActiveUser,
):
    post_res = await db.execute(
        select(CommunityPost).where(
            CommunityPost.id == post_id,
            CommunityPost.deleted_at.is_(None),
        )
    )
    post = post_res.scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    comment_res = await db.execute(
        select(CommunityPostComment).where(
            CommunityPostComment.id == comment_id,
            CommunityPostComment.post_id == post_id,
            CommunityPostComment.deleted_at.is_(None),
        )
    )
    comment = comment_res.scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")

    is_admin = current_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN)
    if comment.author_user_id != current_user.id and not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own comments.",
        )

    comment.deleted_at = datetime.now(timezone.utc)
    post.comments_count = max(0, (post.comments_count or 0) - 1)
    if is_admin:
        db.add(
            AdminAuditLog(
                admin_id=current_user.id,
                action=AuditAction.SETTINGS_UPDATED,
                target_user_id=comment.author_user_id,
                target_resource_type="community_comment",
                target_resource_id=str(comment.id),
                description=f"[Blog Moderation] Removed comment by {comment.author_name} on '{post.title[:80]}'.",
            )
        )
    await db.flush()
    return {
        "deleted": True,
        "id": str(comment.id),
        "post_id": str(post.id),
        "comments_count": post.comments_count,
    }
