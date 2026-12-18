"""
Admin API — user management, dashboard stats, audit logs.
All routes require admin or super_admin role.
"""
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, HTTPException, status, Query
from sqlalchemy import select, func, update, delete
from sqlalchemy.orm import selectinload
from pydantic import BaseModel, EmailStr, Field

from app.core.deps import DBSession, AdminUser, SuperAdminUser
from app.core.config import settings
from app.core.enums import (
    UserRole, AccountStatus, AuditAction, CreativeApplicationStatus,
    JobStatus, AvailabilityStatus, ApplicationStatus,
)
from app.core.security import create_invitation_token, invitation_token_expiry
from app.core.identity import ensure_unique_username, generate_unique_member_id
from app.models import (
    User, CreativeProfile, ClientProfile, Job, JobApplication,
    CreativeApplication, ClientApplication, AdminAuditLog, UserInvitation,
    Announcement, PlatformSetting, PortfolioProject, CreativeCategory,
    PasswordResetToken, CreativeProfileCategory, CreativeProfileSkill,
    WorkExperience, Education, PortfolioMedia, JobSkill,
    ApplicationStatusHistory, SavedJob, Conversation, ConversationParticipant,
    Message, Notification, Subscription, Payment, Report,
    CommunityPost, CommunityPostLike, CommunityPostComment,
)
from app.services.email import email_service

router = APIRouter()


# ─── Dashboard Stats ──────────────────────────────────────────────────────────

@router.get("/dashboard")
async def admin_dashboard(db: DBSession, admin: AdminUser):
    total_users = await db.scalar(select(func.count(User.id)).where(User.deleted_at.is_(None))) or 0
    total_creatives = await db.scalar(
        select(func.count(User.id)).where(User.role == UserRole.CREATIVE, User.deleted_at.is_(None))
    ) or 0
    total_clients = await db.scalar(
        select(func.count(User.id)).where(User.role == UserRole.CLIENT, User.deleted_at.is_(None))
    ) or 0
    total_admins = await db.scalar(
        select(func.count(User.id)).where(
            User.role.in_([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
            User.deleted_at.is_(None),
        )
    ) or 0
    pending_creative_apps = await db.scalar(
        select(func.count(CreativeApplication.id)).where(
            CreativeApplication.status.in_([
                CreativeApplicationStatus.PENDING,
                CreativeApplicationStatus.UNDER_REVIEW,
                CreativeApplicationStatus.MORE_INFO_REQUESTED,
            ])
        )
    ) or 0
    total_creative_apps = await db.scalar(select(func.count(CreativeApplication.id))) or 0
    approved_creative_apps = await db.scalar(
        select(func.count(CreativeApplication.id)).where(
            CreativeApplication.status == CreativeApplicationStatus.APPROVED
        )
    ) or 0
    pending_client_apps = await db.scalar(
        select(func.count(ClientApplication.id)).where(
            ClientApplication.status.in_([
                CreativeApplicationStatus.PENDING,
                CreativeApplicationStatus.UNDER_REVIEW,
                CreativeApplicationStatus.MORE_INFO_REQUESTED,
            ])
        )
    ) or 0
    total_client_apps = await db.scalar(select(func.count(ClientApplication.id))) or 0
    active_jobs = await db.scalar(
        select(func.count(Job.id)).where(Job.status == JobStatus.ACTIVE, Job.deleted_at.is_(None))
    ) or 0
    total_jobs = await db.scalar(
        select(func.count(Job.id)).where(Job.deleted_at.is_(None))
    ) or 0
    total_applications = await db.scalar(select(func.count(JobApplication.id))) or 0
    suspended_accounts = await db.scalar(
        select(func.count(User.id)).where(User.status == AccountStatus.SUSPENDED)
    ) or 0
    invited_accounts = await db.scalar(
        select(func.count(User.id)).where(User.status == AccountStatus.INVITATION_SENT)
    ) or 0
    total_categories = await db.scalar(select(func.count(CreativeCategory.id))) or 0

    acceptance_rate = (
        round((approved_creative_apps / total_creative_apps) * 100, 1)
        if total_creative_apps > 0
        else 0.0
    )

    # ─── Time-series & Distribution Analytics for Admin Charts ───────────────
    def _to_utc(dt: Optional[datetime]) -> Optional[datetime]:
        if dt is None:
            return None
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    now_utc = datetime.now(timezone.utc)
    today_start = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)

    # 30 daily buckets ending today (UTC)
    growth_30d: list[dict] = []
    daily_map: dict[str, dict] = {}
    for offset in range(29, -1, -1):
        day_dt = today_start - timedelta(days=offset)
        day_key = day_dt.strftime("%Y-%m-%d")
        bucket = {
            "key": day_key,
            "label": day_dt.strftime("%b %d"),
            "creatives": 0,
            "clients": 0,
            "jobs": 0,
            "applications": 0,
            "blog_posts": 0,
        }
        growth_30d.append(bucket)
        daily_map[day_key] = bucket

    # 6 monthly buckets ending current month (UTC)
    def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
        total = year * 12 + (month - 1) + delta
        return total // 12, (total % 12) + 1

    growth_6m: list[dict] = []
    monthly_map: dict[str, dict] = {}
    start_year, start_month = _shift_month(now_utc.year, now_utc.month, -5)
    six_months_start = datetime(start_year, start_month, 1, tzinfo=timezone.utc)
    for offset in range(-5, 1):
        y, m = _shift_month(now_utc.year, now_utc.month, offset)
        month_dt = datetime(y, m, 1, tzinfo=timezone.utc)
        month_key = month_dt.strftime("%Y-%m")
        bucket = {
            "key": month_key,
            "label": month_dt.strftime("%b %Y"),
            "creatives": 0,
            "clients": 0,
            "jobs": 0,
            "applications": 0,
            "blog_posts": 0,
        }
        growth_6m.append(bucket)
        monthly_map[month_key] = bucket

    def _bucket_timestamps(timestamps: list, field: str) -> None:
        for raw_ts in timestamps:
            dt = _to_utc(raw_ts)
            if not dt:
                continue
            m_key = dt.strftime("%Y-%m")
            if m_key in monthly_map:
                monthly_map[m_key][field] += 1
            d_key = dt.strftime("%Y-%m-%d")
            if d_key in daily_map:
                daily_map[d_key][field] += 1

    creative_ts_res = await db.execute(
        select(User.created_at).where(
            User.role == UserRole.CREATIVE,
            User.deleted_at.is_(None),
            User.created_at >= six_months_start,
        )
    )
    _bucket_timestamps(list(creative_ts_res.scalars().all()), "creatives")

    client_ts_res = await db.execute(
        select(User.created_at).where(
            User.role == UserRole.CLIENT,
            User.deleted_at.is_(None),
            User.created_at >= six_months_start,
        )
    )
    _bucket_timestamps(list(client_ts_res.scalars().all()), "clients")

    job_ts_res = await db.execute(
        select(Job.created_at).where(
            Job.deleted_at.is_(None),
            Job.created_at >= six_months_start,
        )
    )
    _bucket_timestamps(list(job_ts_res.scalars().all()), "jobs")

    app_ts_res = await db.execute(
        select(JobApplication.created_at).where(
            JobApplication.created_at >= six_months_start,
        )
    )
    _bucket_timestamps(list(app_ts_res.scalars().all()), "applications")

    blog_ts_res = await db.execute(
        select(CommunityPost.created_at).where(
            CommunityPost.deleted_at.is_(None),
            CommunityPost.created_at >= six_months_start,
        )
    )
    _bucket_timestamps(list(blog_ts_res.scalars().all()), "blog_posts")

    # Job application pipeline stages
    job_application_stages = {st.value: 0 for st in ApplicationStatus}
    stage_rows = await db.execute(
        select(JobApplication.status, func.count(JobApplication.id)).group_by(
            JobApplication.status
        )
    )
    for st_val, cnt in stage_rows.all():
        key = st_val.value if hasattr(st_val, "value") else str(st_val)
        job_application_stages[key] = int(cnt or 0)

    # Creative disciplines vs jobs demand
    cats_res = await db.execute(
        select(CreativeCategory)
        .where(CreativeCategory.is_active.is_(True))
        .order_by(CreativeCategory.sort_order.asc(), CreativeCategory.name.asc())
    )
    active_categories = list(cats_res.scalars().all())

    creative_cat_counts_res = await db.execute(
        select(
            CreativeProfileCategory.category_id,
            func.count(func.distinct(CreativeProfileCategory.profile_id)),
        )
        .join(CreativeProfile, CreativeProfile.id == CreativeProfileCategory.profile_id)
        .join(User, User.id == CreativeProfile.user_id)
        .where(User.deleted_at.is_(None))
        .group_by(CreativeProfileCategory.category_id)
    )
    creative_cat_counts = {
        cid: int(cnt or 0) for cid, cnt in creative_cat_counts_res.all()
    }

    job_cat_counts_res = await db.execute(
        select(Job.category_id, func.count(Job.id))
        .where(Job.deleted_at.is_(None), Job.category_id.is_not(None))
        .group_by(Job.category_id)
    )
    job_cat_counts = {cid: int(cnt or 0) for cid, cnt in job_cat_counts_res.all()}

    category_breakdown = sorted(
        [
            {
                "name": cat.name,
                "creatives": creative_cat_counts.get(cat.id, 0),
                "jobs": job_cat_counts.get(cat.id, 0),
            }
            for cat in active_categories
        ],
        key=lambda item: item["creatives"] + item["jobs"],
        reverse=True,
    )

    # Blog engagement summary
    blog_summary_res = await db.execute(
        select(
            func.count(CommunityPost.id),
            func.coalesce(func.sum(CommunityPost.likes_count), 0),
            func.coalesce(func.sum(CommunityPost.comments_count), 0),
        ).where(CommunityPost.deleted_at.is_(None))
    )
    b_posts, b_likes, b_comments = blog_summary_res.one()
    blog_summary = {
        "total_posts": int(b_posts or 0),
        "total_likes": int(b_likes or 0),
        "total_comments": int(b_comments or 0),
    }

    return {
        "total_users": total_users,
        "total_creatives": total_creatives,
        "total_clients": total_clients,
        "total_admins": total_admins,
        "pending_creative_applications": pending_creative_apps,
        "total_creative_applications": total_creative_apps,
        "pending_client_applications": pending_client_apps,
        "total_client_applications": total_client_apps,
        "active_jobs": active_jobs,
        "total_jobs": total_jobs,
        "total_applications": total_applications,
        "suspended_accounts": suspended_accounts,
        "invited_accounts": invited_accounts,
        "total_categories": total_categories,
        "acceptance_rate": acceptance_rate,
        "charts": {
            "growth_30d": growth_30d,
            "growth_6m": growth_6m,
            "job_application_stages": job_application_stages,
            "category_breakdown": category_breakdown,
            "blog_summary": blog_summary,
        },
    }


# ─── User Management ──────────────────────────────────────────────────────────

class CreateUserRequest(BaseModel):
    email: EmailStr
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    username: Optional[str] = None
    phone: Optional[str] = None
    role: UserRole


@router.post("/users", status_code=status.HTTP_201_CREATED)
async def create_user(payload: CreateUserRequest, db: DBSession, admin: AdminUser):
    """Admin creates a client or creative account directly, sends invitation."""
    if payload.role in (UserRole.SUPER_ADMIN, UserRole.ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Use the admin creation endpoint to create administrator accounts.",
        )

    existing = await db.execute(select(User).where(User.email == payload.email.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.")

    assigned_username = await ensure_unique_username(
        db, payload.username, payload.first_name, payload.last_name, payload.email
    )
    assigned_member_id = await generate_unique_member_id(db, payload.role)

    user = User(
        email=payload.email.lower(),
        username=assigned_username,
        member_id=assigned_member_id,
        first_name=payload.first_name,
        last_name=payload.last_name,
        phone=payload.phone,
        role=payload.role,
        status=AccountStatus.INVITATION_SENT,
    )
    db.add(user)
    await db.flush()

    raw_token, token_hash = create_invitation_token()
    invitation = UserInvitation(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=invitation_token_expiry(),
        invited_by_id=admin.id,
    )
    db.add(invitation)

    log = AdminAuditLog(
        admin_id=admin.id,
        action=AuditAction.USER_CREATED,
        target_user_id=user.id,
        description=f"Created {payload.role.value} account for {payload.email}.",
    )
    db.add(log)
    await db.flush()

    await email_service.send_invitation(
        user.email,
        user.first_name,
        raw_token,
        payload.role.value,
        username=user.username,
        member_id=user.member_id,
    )

    if payload.role == UserRole.CREATIVE:
        db.add(CreativeProfile(user_id=user.id, is_public=True))
    elif payload.role == UserRole.CLIENT:
        db.add(ClientProfile(user_id=user.id, organisation_name=f"{user.first_name} {user.last_name}", is_verified=True))

    return {
        "message": f"Account created and invitation sent to {user.email}.",
        "user_id": str(user.id),
        "username": user.username,
        "member_id": user.member_id,
        "activation_url": f"{settings.frontend_url}/activate?token={raw_token}",
    }


@router.get("/users")
async def list_users(
    db: DBSession,
    admin: AdminUser,
    role: Optional[UserRole] = None,
    account_status: Optional[AccountStatus] = Query(None, alias="status"),
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    query = select(User).where(User.deleted_at.is_(None))
    if role:
        query = query.where(User.role == role)
    if account_status:
        query = query.where(User.status == account_status)
    if search:
        query = query.where(
            User.first_name.ilike(f"%{search}%")
            | User.last_name.ilike(f"%{search}%")
            | User.email.ilike(f"%{search}%")
            | User.username.ilike(f"%{search}%")
            | User.member_id.ilike(f"%{search}%")
        )

    total = await db.scalar(select(func.count()).select_from(query.subquery()))
    result = await db.execute(
        query.order_by(User.created_at.desc()).offset((page - 1) * per_page).limit(per_page)
    )
    users = result.scalars().all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [_format_user(u) for u in users],
    }


@router.get("/users/{user_id}")
async def get_user(user_id: UUID, db: DBSession, admin: AdminUser):
    result = await db.execute(select(User).where(User.id == user_id, User.deleted_at.is_(None)))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return _format_user(user, detailed=True)


class UpdateUserStatusRequest(BaseModel):
    action: str  # "suspend", "reactivate", "deactivate"
    reason: Optional[str] = None


@router.post("/users/{user_id}/status")
async def update_user_status(
    user_id: UUID,
    payload: UpdateUserStatusRequest,
    db: DBSession,
    admin: AdminUser,
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    action_map = {
        "suspend": (AccountStatus.SUSPENDED, AuditAction.USER_SUSPENDED),
        "reactivate": (AccountStatus.ACTIVE, AuditAction.USER_REACTIVATED),
        "deactivate": (AccountStatus.DEACTIVATED, AuditAction.USER_DEACTIVATED),
    }
    if payload.action not in action_map:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid action.")

    new_status, audit_action = action_map[payload.action]
    user.status = new_status

    log = AdminAuditLog(
        admin_id=admin.id,
        action=audit_action,
        target_user_id=user.id,
        description=f"{payload.action.capitalize()} user {user.email}. Reason: {payload.reason or 'N/A'}",
    )
    db.add(log)

    return {"message": f"User status updated to {new_status.value}."}


@router.post("/users/{user_id}/resend-invitation")
async def resend_invitation(user_id: UUID, db: DBSession, admin: AdminUser):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or user.status != AccountStatus.INVITATION_SENT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User not found or not in invitation_sent state.",
        )

    raw_token, token_hash = create_invitation_token()
    invitation = UserInvitation(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=invitation_token_expiry(),
        invited_by_id=admin.id,
    )
    db.add(invitation)
    await db.flush()

    await email_service.send_invitation(user.email, user.first_name, raw_token, user.role.value)
    return {
        "message": f"New invitation sent to {user.email}.",
        "activation_url": f"{settings.frontend_url}/activate?token={raw_token}",
    }


@router.delete("/users/{user_id}")
async def delete_user_account(
    user_id: UUID,
    db: DBSession,
    admin: AdminUser,
):
    """
    Permanently delete a non-super-admin user account and all dependent records,
    freeing up its email and @username for fresh registration.
    """
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot delete your own admin account.",
        )
    if user.role == UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Admin accounts cannot be deleted.",
        )
    if user.role == UserRole.ADMIN and admin.role != UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Super Admin can delete an administrator account.",
        )

    deleted_email = user.email
    deleted_role = user.role.value
    deleted_username = user.username

    # 1. Clean up CreativeProfile + children
    creative_profile = await db.scalar(
        select(CreativeProfile).where(CreativeProfile.user_id == user.id)
    )
    if creative_profile:
        cp_app_ids = list(
            (
                await db.execute(
                    select(JobApplication.id).where(
                        JobApplication.creative_profile_id == creative_profile.id
                    )
                )
            ).scalars().all()
        )
        if cp_app_ids:
            await db.execute(
                delete(ApplicationStatusHistory).where(
                    ApplicationStatusHistory.application_id.in_(cp_app_ids)
                )
            )
            await db.execute(
                update(Conversation)
                .where(Conversation.job_application_id.in_(cp_app_ids))
                .values(job_application_id=None)
            )
        await db.execute(
            delete(JobApplication).where(JobApplication.creative_profile_id == creative_profile.id)
        )
        await db.execute(
            delete(SavedJob).where(SavedJob.creative_profile_id == creative_profile.id)
        )

        proj_ids = list(
            (
                await db.execute(
                    select(PortfolioProject.id).where(
                        PortfolioProject.profile_id == creative_profile.id
                    )
                )
            ).scalars().all()
        )
        if proj_ids:
            await db.execute(delete(PortfolioMedia).where(PortfolioMedia.project_id.in_(proj_ids)))
        await db.execute(
            delete(PortfolioProject).where(PortfolioProject.profile_id == creative_profile.id)
        )
        await db.execute(
            delete(CreativeProfileCategory).where(
                CreativeProfileCategory.profile_id == creative_profile.id
            )
        )
        await db.execute(
            delete(CreativeProfileSkill).where(
                CreativeProfileSkill.profile_id == creative_profile.id
            )
        )
        await db.execute(
            delete(WorkExperience).where(WorkExperience.profile_id == creative_profile.id)
        )
        await db.execute(delete(Education).where(Education.profile_id == creative_profile.id))
        await db.delete(creative_profile)

    # 2. Clean up ClientProfile + jobs + children
    client_profile = await db.scalar(
        select(ClientProfile).where(ClientProfile.user_id == user.id)
    )
    if client_profile:
        job_ids = list(
            (
                await db.execute(select(Job.id).where(Job.client_id == client_profile.id))
            ).scalars().all()
        )
        if job_ids:
            job_app_ids = list(
                (
                    await db.execute(
                        select(JobApplication.id).where(JobApplication.job_id.in_(job_ids))
                    )
                ).scalars().all()
            )
            if job_app_ids:
                await db.execute(
                    delete(ApplicationStatusHistory).where(
                        ApplicationStatusHistory.application_id.in_(job_app_ids)
                    )
                )
                await db.execute(
                    update(Conversation)
                    .where(Conversation.job_application_id.in_(job_app_ids))
                    .values(job_application_id=None)
                )
            await db.execute(delete(JobApplication).where(JobApplication.job_id.in_(job_ids)))
            await db.execute(delete(SavedJob).where(SavedJob.job_id.in_(job_ids)))
            await db.execute(delete(JobSkill).where(JobSkill.job_id.in_(job_ids)))
            await db.execute(
                update(Report).where(Report.reported_job_id.in_(job_ids)).values(reported_job_id=None)
            )
            await db.execute(delete(Job).where(Job.id.in_(job_ids)))
        await db.delete(client_profile)

    # 3. Clean up direct User foreign-key links
    await db.execute(delete(UserInvitation).where(UserInvitation.user_id == user.id))
    await db.execute(
        update(UserInvitation).where(UserInvitation.invited_by_id == user.id).values(invited_by_id=None)
    )
    await db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id))
    await db.execute(delete(Message).where(Message.sender_id == user.id))
    await db.execute(delete(ConversationParticipant).where(ConversationParticipant.user_id == user.id))
    await db.execute(delete(Notification).where(Notification.user_id == user.id))
    await db.execute(delete(Payment).where(Payment.user_id == user.id))
    await db.execute(delete(Subscription).where(Subscription.user_id == user.id))
    await db.execute(delete(Report).where(Report.reporter_id == user.id))
    await db.execute(
        update(Report).where(Report.reported_user_id == user.id).values(reported_user_id=None)
    )
    await db.execute(
        update(Report).where(Report.reviewed_by_id == user.id).values(reviewed_by_id=None)
    )
    await db.execute(delete(Announcement).where(Announcement.created_by_id == user.id))
    await db.execute(update(Job).where(Job.moderated_by_id == user.id).values(moderated_by_id=None))
    await db.execute(
        update(ApplicationStatusHistory)
        .where(ApplicationStatusHistory.changed_by_id == user.id)
        .values(changed_by_id=None)
    )
    await db.execute(
        update(PlatformSetting).where(PlatformSetting.updated_by_id == user.id).values(updated_by_id=None)
    )
    await db.execute(
        update(AdminAuditLog).where(AdminAuditLog.target_user_id == user.id).values(target_user_id=None)
    )
    await db.execute(delete(AdminAuditLog).where(AdminAuditLog.admin_id == user.id))
    await db.execute(
        update(CommunityPost).where(CommunityPost.author_user_id == user.id).values(author_user_id=None)
    )
    await db.execute(
        update(CommunityPostLike).where(CommunityPostLike.user_id == user.id).values(user_id=None)
    )
    await db.execute(
        update(CommunityPostComment)
        .where(CommunityPostComment.author_user_id == user.id)
        .values(author_user_id=None)
    )

    # Clear pre-account vetting applications linked to this user or email so they can re-apply
    await db.execute(
        update(CreativeApplication)
        .where(CreativeApplication.reviewed_by_id == user.id)
        .values(reviewed_by_id=None)
    )
    await db.execute(
        update(ClientApplication)
        .where(ClientApplication.reviewed_by_id == user.id)
        .values(reviewed_by_id=None)
    )
    await db.execute(
        delete(CreativeApplication).where(
            (CreativeApplication.provisioned_user_id == user.id)
            | (CreativeApplication.email == deleted_email.lower())
        )
    )
    await db.execute(
        delete(ClientApplication).where(
            (ClientApplication.provisioned_user_id == user.id)
            | (ClientApplication.email == deleted_email.lower())
        )
    )

    await db.delete(user)
    await db.flush()

    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action=AuditAction.USER_DEACTIVATED,
            target_user_id=None,
            target_resource_type="user",
            target_resource_id=str(user_id),
            description=f"Permanently deleted {deleted_role} account {deleted_email} (@{deleted_username or 'none'}).",
        )
    )
    await db.flush()

    return {
        "message": f"Permanently deleted account {deleted_email} and freed its email/username for re-registration.",
        "deleted_user_id": str(user_id),
    }


# ─── Admin Creation (super admin only) ───────────────────────────────────────

class CreateAdminRequest(BaseModel):
    email: EmailStr
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    is_super_admin: bool = False


@router.post("/admins", status_code=status.HTTP_201_CREATED)
async def create_admin(payload: CreateAdminRequest, db: DBSession, super_admin: SuperAdminUser):
    existing = await db.execute(select(User).where(User.email == payload.email.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.")

    role = UserRole.SUPER_ADMIN if payload.is_super_admin else UserRole.ADMIN
    assigned_username = await ensure_unique_username(
        db, None, payload.first_name, payload.last_name, payload.email
    )
    assigned_member_id = await generate_unique_member_id(db, role)
    user = User(
        email=payload.email.lower(),
        username=assigned_username,
        member_id=assigned_member_id,
        first_name=payload.first_name,
        last_name=payload.last_name,
        role=role,
        status=AccountStatus.INVITATION_SENT,
    )
    db.add(user)
    await db.flush()

    raw_token, token_hash = create_invitation_token()
    invitation = UserInvitation(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=invitation_token_expiry(),
        invited_by_id=super_admin.id,
    )
    db.add(invitation)

    log = AdminAuditLog(
        admin_id=super_admin.id,
        action=AuditAction.ADMIN_CREATED,
        target_user_id=user.id,
        description=f"Created {role.value} account for {payload.email}.",
    )
    db.add(log)
    await db.flush()

    await email_service.send_invitation(user.email, user.first_name, raw_token, role.value)
    return {
        "message": f"Admin account created and invitation sent to {user.email}.",
        "user_id": str(user.id),
        "activation_url": f"{settings.frontend_url}/activate?token={raw_token}",
    }


# ─── Deep Creatives & Clients Roster + Job Moderation ─────────────────────────

@router.get("/creatives")
async def admin_list_creatives(db: DBSession, admin: AdminUser):
    """Full roster of all Creative accounts with profile, portfolio, and activity details."""
    result = await db.execute(
        select(User)
        .options(
            selectinload(User.creative_profile).selectinload(CreativeProfile.portfolio_projects),
            selectinload(User.creative_profile).selectinload(CreativeProfile.work_experiences),
            selectinload(User.creative_profile).selectinload(CreativeProfile.education),
        )
        .where(User.role == UserRole.CREATIVE, User.deleted_at.is_(None))
        .order_by(User.created_at.desc())
    )
    users = result.scalars().all()
    items = []
    for u in users:
        p = u.creative_profile
        apps_count = 0
        if p:
            apps_count = (
                await db.scalar(
                    select(func.count(JobApplication.id)).where(JobApplication.creative_profile_id == p.id)
                )
                or 0
            )
        items.append({
            "user_id": str(u.id),
            "profile_id": str(p.id) if p else None,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "name": f"{u.first_name} {u.last_name}",
            "email": u.email,
            "username": u.username,
            "member_id": u.member_id,
            "verification_url": f"https://ze-creatives.vercel.app/verify/{u.member_id or (str(p.id) if p else str(u.id))}",
            "qr_svg_url": f"/api/v1/public/creatives/{u.member_id or (str(p.id) if p else str(u.id))}/qr.svg",
            "phone": u.phone,
            "status": u.status.value,
            "is_email_verified": u.is_email_verified,
            "created_at": u.created_at.isoformat(),
            "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            "professional_headline": p.professional_headline if p else None,
            "bio": p.bio if p else None,
            "location": p.location if p else None,
            "country": p.country if p else None,
            "years_experience": p.years_experience if p else None,
            "hourly_rate_min": p.hourly_rate_min if p else None,
            "hourly_rate_max": p.hourly_rate_max if p else None,
            "currency": p.currency if p else "NGN",
            "availability": p.availability.value if (p and p.availability) else "available",
            "is_public": p.is_public if p else False,
            "onboarding_completed": p.onboarding_completed if p else False,
            "onboarding_step": p.onboarding_step if p else 1,
            "profile_views": p.profile_views if p else 0,
            "website_url": p.website_url if p else None,
            "dribbble_url": p.dribbble_url if p else None,
            "behance_url": p.behance_url if p else None,
            "linkedin_url": p.linkedin_url if p else None,
            "instagram_url": p.instagram_url if p else None,
            "portfolio_projects_count": len(p.portfolio_projects) if p else 0,
            "portfolio_projects": [
                {
                    "id": str(proj.id),
                    "title": proj.title,
                    "description": proj.description,
                    "project_url": proj.project_url,
                    "cover_image_url": proj.cover_image_url,
                    "is_featured": proj.is_featured,
                }
                for proj in (p.portfolio_projects if p else [])
            ],
            "job_applications_count": apps_count,
        })
    return {"total": len(items), "items": items}


class AdminUpdateCreativeRequest(BaseModel):
    is_public: Optional[bool] = None
    availability: Optional[AvailabilityStatus] = None
    professional_headline: Optional[str] = None
    account_action: Optional[str] = None  # "suspend", "reactivate", "deactivate"


@router.patch("/creatives/{user_id}")
async def admin_update_creative(
    user_id: UUID,
    payload: AdminUpdateCreativeRequest,
    db: DBSession,
    admin: AdminUser,
):
    result = await db.execute(
        select(User).options(selectinload(User.creative_profile)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if not user or user.role != UserRole.CREATIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Creative not found.")

    profile = user.creative_profile
    if not profile:
        profile = CreativeProfile(user_id=user.id)
        db.add(profile)
        await db.flush()

    if payload.is_public is not None:
        profile.is_public = payload.is_public
    if payload.availability is not None:
        profile.availability = payload.availability
    if payload.professional_headline is not None:
        profile.professional_headline = payload.professional_headline
    if payload.account_action in ("suspend", "reactivate", "deactivate"):
        status_map = {
            "suspend": AccountStatus.SUSPENDED,
            "reactivate": AccountStatus.ACTIVE,
            "deactivate": AccountStatus.DEACTIVATED,
        }
        user.status = status_map[payload.account_action]

    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action=AuditAction.SETTINGS_UPDATED,
            target_user_id=user.id,
            description=f"Updated creative governance settings for {user.email}.",
        )
    )
    return {"message": "Creative profile governance updated."}


@router.get("/clients")
async def admin_list_clients(db: DBSession, admin: AdminUser):
    """Full roster of all Client accounts with organisation profile and posted jobs."""
    result = await db.execute(
        select(User)
        .options(selectinload(User.client_profile).selectinload(ClientProfile.jobs))
        .where(User.role == UserRole.CLIENT, User.deleted_at.is_(None))
        .order_by(User.created_at.desc())
    )
    users = result.scalars().all()
    items = []
    for u in users:
        c = u.client_profile
        jobs = [j for j in (c.jobs if c else []) if j.deleted_at is None]
        items.append({
            "user_id": str(u.id),
            "profile_id": str(c.id) if c else None,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "contact_name": f"{u.first_name} {u.last_name}",
            "email": u.email,
            "username": u.username,
            "member_id": u.member_id,
            "phone": u.phone,
            "status": u.status.value,
            "created_at": u.created_at.isoformat(),
            "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            "organisation_name": c.organisation_name if c else f"{u.first_name} {u.last_name}",
            "industry": c.industry if c else None,
            "company_size": c.company_size if c else None,
            "website_url": c.website_url if c else None,
            "description": c.description if c else None,
            "location": c.location if c else None,
            "country": c.country if c else None,
            "is_verified": c.is_verified if c else False,
            "jobs_count": len(jobs),
            "jobs": [
                {
                    "id": str(j.id),
                    "title": j.title,
                    "status": j.status.value if hasattr(j.status, "value") else str(j.status),
                    "location": j.location,
                    "salary_min": j.salary_min,
                    "salary_max": j.salary_max,
                    "currency": j.currency,
                    "is_featured": j.is_featured,
                    "applications_count": j.applications_count,
                    "created_at": j.created_at.isoformat(),
                }
                for j in jobs
            ],
        })
    return {"total": len(items), "items": items}


class AdminUpdateClientRequest(BaseModel):
    is_verified: Optional[bool] = None
    organisation_name: Optional[str] = None
    industry: Optional[str] = None
    account_action: Optional[str] = None  # "suspend", "reactivate", "deactivate"


@router.patch("/clients/{user_id}")
async def admin_update_client(
    user_id: UUID,
    payload: AdminUpdateClientRequest,
    db: DBSession,
    admin: AdminUser,
):
    result = await db.execute(
        select(User).options(selectinload(User.client_profile)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if not user or user.role != UserRole.CLIENT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found.")

    profile = user.client_profile
    if not profile:
        profile = ClientProfile(user_id=user.id, organisation_name=f"{user.first_name} {user.last_name}")
        db.add(profile)
        await db.flush()

    if payload.is_verified is not None:
        profile.is_verified = payload.is_verified
    if payload.organisation_name is not None:
        profile.organisation_name = payload.organisation_name
    if payload.industry is not None:
        profile.industry = payload.industry
    if payload.account_action in ("suspend", "reactivate", "deactivate"):
        status_map = {
            "suspend": AccountStatus.SUSPENDED,
            "reactivate": AccountStatus.ACTIVE,
            "deactivate": AccountStatus.DEACTIVATED,
        }
        user.status = status_map[payload.account_action]

    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action=AuditAction.SETTINGS_UPDATED,
            target_user_id=user.id,
            description=f"Updated client workspace governance for {user.email}.",
        )
    )
    return {"message": "Client workspace governance updated."}


@router.get("/jobs")
async def admin_list_jobs(db: DBSession, admin: AdminUser):
    """List all jobs across the platform for admin moderation."""
    result = await db.execute(
        select(Job)
        .options(selectinload(Job.client).selectinload(ClientProfile.user), selectinload(Job.category))
        .where(Job.deleted_at.is_(None))
        .order_by(Job.created_at.desc())
    )
    jobs = result.scalars().all()
    items = []
    for j in jobs:
        apps_count = (
            await db.scalar(select(func.count(JobApplication.id)).where(JobApplication.job_id == j.id))
            or j.applications_count
            or 0
        )
        items.append({
            "id": str(j.id),
            "title": j.title,
            "description": j.description,
            "responsibilities": j.responsibilities,
            "requirements": j.requirements,
            "preferred_skills": j.preferred_skills,
            "location": j.location,
            "country": j.country,
            "work_arrangement": j.work_arrangement.value if j.work_arrangement else None,
            "employment_type": j.employment_type.value if j.employment_type else None,
            "experience_level": j.experience_level.value if j.experience_level else None,
            "salary_min": j.salary_min,
            "salary_max": j.salary_max,
            "currency": j.currency,
            "status": j.status.value if hasattr(j.status, "value") else str(j.status),
            "is_featured": j.is_featured,
            "views_count": j.views_count,
            "applications_count": apps_count,
            "moderation_notes": j.moderation_notes,
            "category_name": j.category.name if j.category else "Design & Creative",
            "organisation_name": j.client.organisation_name if j.client else "Client Studio",
            "client_email": j.client.user.email if (j.client and j.client.user) else None,
            "created_at": j.created_at.isoformat(),
        })
    return {"total": len(items), "items": items}


class AdminModerateJobRequest(BaseModel):
    status: Optional[JobStatus] = None
    is_featured: Optional[bool] = None
    moderation_notes: Optional[str] = None


@router.patch("/jobs/{job_id}")
async def admin_moderate_job(
    job_id: UUID,
    payload: AdminModerateJobRequest,
    db: DBSession,
    admin: AdminUser,
):
    result = await db.execute(select(Job).where(Job.id == job_id, Job.deleted_at.is_(None)))
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")

    if payload.status is not None:
        job.status = payload.status
        if payload.status == JobStatus.ACTIVE and not job.published_at:
            job.published_at = datetime.now(timezone.utc)
    if payload.is_featured is not None:
        job.is_featured = payload.is_featured
    if payload.moderation_notes is not None:
        job.moderation_notes = payload.moderation_notes
    job.moderated_by_id = admin.id

    audit_action = (
        AuditAction.JOB_APPROVED
        if payload.status == JobStatus.ACTIVE
        else AuditAction.JOB_REJECTED
        if payload.status == JobStatus.REJECTED
        else AuditAction.SETTINGS_UPDATED
    )
    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action=audit_action,
            target_resource_type="job",
            target_resource_id=str(job.id),
            description=f"Moderated job '{job.title}' (status={job.status.value}, featured={job.is_featured}).",
        )
    )
    return {"message": f"Job '{job.title}' updated."}


# ─── Audit Logs ───────────────────────────────────────────────────────────────

@router.get("/audit-logs")
async def get_audit_logs(
    db: DBSession,
    admin: AdminUser,
    action: Optional[str] = None,
    admin_id: Optional[UUID] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
):
    query = select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc())
    if action:
        query = query.where(AdminAuditLog.action == action)
    if admin_id:
        query = query.where(AdminAuditLog.admin_id == admin_id)

    total = await db.scalar(select(func.count()).select_from(query.subquery()))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    logs = result.scalars().all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            {
                "id": str(l.id),
                "admin_id": str(l.admin_id),
                "action": l.action.value,
                "target_user_id": str(l.target_user_id) if l.target_user_id else None,
                "description": l.description,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ],
    }


# ─── Announcements ────────────────────────────────────────────────────────────

class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str
    target_roles: Optional[list[str]] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None


@router.post("/announcements", status_code=status.HTTP_201_CREATED)
async def create_announcement(payload: AnnouncementCreate, db: DBSession, admin: AdminUser):
    announcement = Announcement(
        title=payload.title,
        content=payload.content,
        target_roles=payload.target_roles,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        created_by_id=admin.id,
    )
    db.add(announcement)
    await db.flush()
    return {"message": "Announcement created.", "id": str(announcement.id)}


@router.get("/announcements")
async def list_announcements(db: DBSession, admin: AdminUser, page: int = Query(1, ge=1), per_page: int = 20):
    result = await db.execute(
        select(Announcement).order_by(Announcement.created_at.desc()).offset((page - 1) * per_page).limit(per_page)
    )
    items = result.scalars().all()
    return [
        {
            "id": str(a.id),
            "title": a.title,
            "content": a.content,
            "target_roles": a.target_roles,
            "is_active": a.is_active,
            "starts_at": a.starts_at.isoformat() if a.starts_at else None,
            "ends_at": a.ends_at.isoformat() if a.ends_at else None,
            "created_at": a.created_at.isoformat(),
        }
        for a in items
    ]


# ─── Platform Settings ────────────────────────────────────────────────────────

@router.get("/settings")
async def get_platform_settings(db: DBSession, admin: AdminUser):
    result = await db.execute(select(PlatformSetting))
    settings_list = result.scalars().all()
    return {s.key: {"value": s.value, "value_json": s.value_json, "description": s.description} for s in settings_list}


class SettingUpdate(BaseModel):
    value: Optional[str] = None
    value_json: Optional[dict] = None


@router.put("/settings/{key}")
async def update_platform_setting(key: str, payload: SettingUpdate, db: DBSession, admin: AdminUser):
    result = await db.execute(select(PlatformSetting).where(PlatformSetting.key == key))
    setting = result.scalar_one_or_none()
    if not setting:
        setting = PlatformSetting(key=key)
        db.add(setting)

    setting.value = payload.value
    setting.value_json = payload.value_json
    setting.updated_by_id = admin.id
    return {"message": f"Setting '{key}' updated."}


class TestEmailRequest(BaseModel):
    to_email: Optional[EmailStr] = None


@router.get("/email-status")
async def get_email_status(admin: AdminUser):
    return {
        "enabled": email_service.enabled,
        "provider": email_service.provider,
        "email_from": settings.EMAIL_FROM,
        "email_from_name": settings.EMAIL_FROM_NAME,
    }


@router.post("/test-email")
async def send_admin_test_email(
    admin: AdminUser,
    payload: Optional[TestEmailRequest] = None,
):
    target_email = str(payload.to_email) if payload and payload.to_email else admin.email
    sent = await email_service.send_test_email(target_email)
    return {
        "sent": sent,
        "provider": email_service.provider,
        "to": target_email,
    }


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _format_user(user: User, detailed: bool = False) -> dict:
    data = {
        "id": str(user.id),
        "email": user.email,
        "username": user.username,
        "member_id": user.member_id,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": user.role.value,
        "status": user.status.value,
        "avatar_url": user.avatar_url,
        "phone": user.phone,
        "is_email_verified": user.is_email_verified,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "created_at": user.created_at.isoformat(),
    }
    return data
