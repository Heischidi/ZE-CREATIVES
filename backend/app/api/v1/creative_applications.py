"""
Creative Application Routes
- Public: Submit creative application (no account created)
- Admin: List, review, approve, reject applications
"""
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone
import logging

from fastapi import APIRouter, HTTPException, status, Query
from sqlalchemy import select, func
from pydantic import BaseModel, EmailStr, Field

from app.core.deps import DBSession, AdminUser
from app.core.enums import CreativeApplicationStatus, AccountStatus, UserRole, AuditAction, AvailabilityStatus
from app.core.identity import (
    validate_username,
    is_username_available,
    ensure_unique_username,
    generate_unique_member_id,
)
from app.models import CreativeApplication, CreativeProfile, CreativeProfileSkill, PortfolioProject, User, UserInvitation, AdminAuditLog
from app.core.security import create_invitation_token, invitation_token_expiry, get_password_hash
from app.core.config import settings
from app.services.email import email_service

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── Public Schemas ───────────────────────────────────────────────────────────

class CreativeApplicationCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    username: Optional[str] = Field(None, min_length=3, max_length=30)
    password: Optional[str] = Field(None, min_length=8, max_length=128)
    phone: Optional[str] = None
    location: Optional[str] = None
    professional_headline: Optional[str] = Field(None, max_length=200)
    bio: Optional[str] = None
    years_experience: Optional[int] = Field(None, ge=0, le=60)
    creative_categories: Optional[list[str]] = None
    skills: Optional[list[str]] = None
    portfolio_links: Optional[list[str]] = None
    former_projects: Optional[list[dict]] = None
    social_links: Optional[dict] = None
    supporting_documents: Optional[list[dict]] = None
    additional_notes: Optional[str] = None


class ReviewApplicationRequest(BaseModel):
    action: str  # "approve", "reject", "under_review", "request_info"
    notes: Optional[str] = None
    rejection_reason: Optional[str] = None


# ─── Public Endpoints ─────────────────────────────────────────────────────────

@router.post("", status_code=status.HTTP_201_CREATED)
@router.post("/", status_code=status.HTTP_201_CREATED, include_in_schema=False)
async def submit_creative_application(payload: CreativeApplicationCreate, db: DBSession):
    """
    Public endpoint — anyone can submit a creative application.
    Does NOT create a user account. Account & workspace are only created after Super Admin approval.
    """
    normalized_email = payload.email.lower().strip()

    existing_user = await db.scalar(select(User).where(User.email == normalized_email))
    if existing_user and existing_user.status in (AccountStatus.ACTIVE, AccountStatus.INVITATION_SENT):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An approved account with this email already exists. Please sign in.",
        )

    existing_pending = await db.scalar(
        select(CreativeApplication).where(
            CreativeApplication.email == normalized_email,
            CreativeApplication.status.in_([
                CreativeApplicationStatus.PENDING,
                CreativeApplicationStatus.UNDER_REVIEW,
                CreativeApplicationStatus.MORE_INFO_REQUESTED,
            ]),
        )
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An application with this email is already pending vetting review.",
        )

    clean_username: Optional[str] = None
    if payload.username:
        try:
            clean_username = validate_username(payload.username)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        if not await is_username_available(db, clean_username):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '@{clean_username}' is already taken. Please choose another.",
            )

    hashed_pw = get_password_hash(payload.password) if payload.password else None

    application = CreativeApplication(
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        email=normalized_email,
        username=clean_username,
        hashed_password=hashed_pw,
        phone=payload.phone,
        location=payload.location,
        professional_headline=payload.professional_headline,
        bio=payload.bio,
        years_experience=payload.years_experience,
        creative_categories=payload.creative_categories,
        skills=payload.skills,
        portfolio_links=payload.portfolio_links,
        former_projects=payload.former_projects,
        social_links=payload.social_links,
        supporting_documents=payload.supporting_documents,
        additional_notes=payload.additional_notes,
        status=CreativeApplicationStatus.PENDING,
    )
    db.add(application)
    await db.flush()

    email_sent = False
    try:
        email_sent = await email_service.send_application_received(
            application.email, application.first_name, role="creative"
        )
    except Exception as exc:
        logger.warning(f"Failed to send creative acknowledgement email: {exc}")

    return {
        "message": "Application submitted for vetting. You will receive an email once our team reviews your details.",
        "application_id": str(application.id),
        "email_sent": email_sent,
    }


# ─── Admin Endpoints ──────────────────────────────────────────────────────────

@router.get("")
@router.get("/", include_in_schema=False)
async def list_creative_applications(
    db: DBSession,
    admin: AdminUser,
    status_filter: Optional[CreativeApplicationStatus] = Query(None, alias="status"),
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    query = select(CreativeApplication)
    if status_filter:
        query = query.where(CreativeApplication.status == status_filter)
    if search:
        query = query.where(
            (CreativeApplication.first_name.ilike(f"%{search}%"))
            | (CreativeApplication.last_name.ilike(f"%{search}%"))
            | (CreativeApplication.email.ilike(f"%{search}%"))
        )

    total = await db.scalar(select(func.count()).select_from(query.subquery()))
    applications = await db.execute(
        query.order_by(CreativeApplication.created_at.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    apps = applications.scalars().all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            {
                "id": str(a.id),
                "first_name": a.first_name,
                "last_name": a.last_name,
                "email": a.email,
                "username": a.username,
                "phone": a.phone,
                "location": a.location,
                "professional_headline": a.professional_headline,
                "bio": a.bio,
                "years_experience": a.years_experience,
                "creative_categories": a.creative_categories or [],
                "skills": a.skills or [],
                "portfolio_links": a.portfolio_links or [],
                "former_projects": a.former_projects or [],
                "social_links": a.social_links or {},
                "supporting_documents": a.supporting_documents or [],
                "additional_notes": a.additional_notes,
                "review_notes": a.review_notes,
                "rejection_reason": a.rejection_reason,
                "status": a.status.value,
                "created_at": a.created_at.isoformat(),
                "reviewed_at": a.reviewed_at.isoformat() if a.reviewed_at else None,
            }
            for a in apps
        ],
    }


@router.get("/{application_id}")
async def get_creative_application(application_id: UUID, db: DBSession, admin: AdminUser):
    result = await db.execute(
        select(CreativeApplication).where(CreativeApplication.id == application_id)
    )
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    return {
        "id": str(app.id),
        "first_name": app.first_name,
        "last_name": app.last_name,
        "email": app.email,
        "username": app.username,
        "phone": app.phone,
        "location": app.location,
        "professional_headline": app.professional_headline,
        "bio": app.bio,
        "years_experience": app.years_experience,
        "creative_categories": app.creative_categories or [],
        "skills": app.skills or [],
        "portfolio_links": app.portfolio_links or [],
        "former_projects": app.former_projects or [],
        "social_links": app.social_links or {},
        "supporting_documents": app.supporting_documents or [],
        "additional_notes": app.additional_notes,
        "status": app.status.value,
        "review_notes": app.review_notes,
        "rejection_reason": app.rejection_reason,
        "reviewed_at": app.reviewed_at.isoformat() if app.reviewed_at else None,
        "created_at": app.created_at.isoformat(),
    }


@router.post("/{application_id}/review")
async def review_creative_application(
    application_id: UUID,
    payload: ReviewApplicationRequest,
    db: DBSession,
    admin: AdminUser,
):
    result = await db.execute(
        select(CreativeApplication).where(CreativeApplication.id == application_id)
    )
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    app.reviewed_by_id = admin.id
    app.reviewed_at = datetime.now(timezone.utc)
    if payload.notes is not None:
        app.review_notes = payload.notes

    if payload.action == "approve":
        if app.status == CreativeApplicationStatus.APPROVED and app.provisioned_user_id:
            return {
                "message": f"Application for {app.email} is already approved.",
                "user_id": str(app.provisioned_user_id),
            }

        app.status = CreativeApplicationStatus.APPROVED
        app.rejection_reason = None

        existing_user = (
            await db.execute(select(User).where(User.email == app.email.lower(), User.deleted_at.is_(None)))
        ).scalar_one_or_none()
        if existing_user:
            new_user = existing_user
            if new_user.role not in (UserRole.SUPER_ADMIN, UserRole.ADMIN):
                new_user.role = UserRole.CREATIVE
                if app.hashed_password:
                    new_user.hashed_password = app.hashed_password
                    new_user.status = AccountStatus.ACTIVE
                    new_user.is_email_verified = True
                elif new_user.status != AccountStatus.ACTIVE:
                    new_user.status = AccountStatus.INVITATION_SENT
            if not new_user.username:
                new_user.username = await ensure_unique_username(
                    db, app.username, app.first_name, app.last_name, app.email, exclude_user_id=new_user.id
                )
            if not new_user.member_id:
                new_user.member_id = await generate_unique_member_id(db, UserRole.CREATIVE)
        else:
            assigned_username = await ensure_unique_username(
                db, app.username, app.first_name, app.last_name, app.email
            )
            assigned_member_id = await generate_unique_member_id(db, UserRole.CREATIVE)
            new_user = User(
                email=app.email.lower(),
                username=assigned_username,
                member_id=assigned_member_id,
                hashed_password=app.hashed_password,
                first_name=app.first_name,
                last_name=app.last_name,
                phone=app.phone,
                role=UserRole.CREATIVE,
                status=AccountStatus.ACTIVE if app.hashed_password else AccountStatus.INVITATION_SENT,
                is_email_verified=bool(app.hashed_password),
            )
            db.add(new_user)
            await db.flush()

        existing_profile = (
            await db.execute(select(CreativeProfile).where(CreativeProfile.user_id == new_user.id))
        ).scalar_one_or_none()
        if not existing_profile:
            first_link = (app.portfolio_links or [None])[0]
            socials = app.social_links or {}
            profile = CreativeProfile(
                user_id=new_user.id,
                professional_headline=app.professional_headline,
                bio=app.bio,
                location=app.location,
                years_experience=app.years_experience,
                availability=AvailabilityStatus.AVAILABLE,
                is_public=True,
                website_url=first_link or socials.get("website"),
                behance_url=socials.get("behance"),
                dribbble_url=socials.get("dribbble"),
                instagram_url=socials.get("instagram"),
                linkedin_url=socials.get("linkedin"),
            )
            db.add(profile)
            await db.flush()

            # Import submitted skills
            for sk in (app.skills or []):
                if isinstance(sk, str) and sk.strip():
                    db.add(
                        CreativeProfileSkill(
                            profile_id=profile.id,
                            custom_skill=sk.strip(),
                            proficiency_level=4,
                        )
                    )

            # Import submitted former projects into PortfolioProject showcase
            for idx, fp in enumerate(app.former_projects or []):
                if isinstance(fp, dict) and fp.get("title"):
                    db.add(
                        PortfolioProject(
                            profile_id=profile.id,
                            title=str(fp.get("title"))[:200],
                            description=fp.get("description") or fp.get("role") or None,
                            project_url=fp.get("link") or None,
                            cover_image_url=fp.get("image_url") or None,
                            is_featured=(idx == 0),
                            is_public=True,
                            sort_order=idx + 1,
                        )
                    )

        raw_token, token_hash = create_invitation_token()
        invitation = UserInvitation(
            user_id=new_user.id,
            token_hash=token_hash,
            expires_at=invitation_token_expiry(),
            invited_by_id=admin.id,
        )
        db.add(invitation)
        app.provisioned_user_id = new_user.id

        db.add(
            AdminAuditLog(
                admin_id=admin.id,
                action=AuditAction.USER_APPROVED,
                target_user_id=new_user.id,
                target_resource_type="creative_application",
                target_resource_id=str(app.id),
                description=f"Approved creative application for {app.email}. Creative Studio created and invitation sent.",
            )
        )
        await db.flush()

        email_sent = False
        try:
            email_sent = await email_service.send_invitation(
                app.email,
                app.first_name,
                raw_token,
                "creative",
                username=new_user.username,
                member_id=new_user.member_id,
                has_password=bool(new_user.hashed_password),
            )
        except Exception as exc:
            logger.warning(f"Failed to send creative approval emails: {exc}")

        activation_url = f"{settings.frontend_url}/activate?token={raw_token}"
        return {
            "message": f"Application approved. Creative Studio created and invitation sent to {app.email}.",
            "user_id": str(new_user.id),
            "username": new_user.username,
            "member_id": new_user.member_id,
            "activation_url": activation_url,
            "email_sent": email_sent,
        }

    elif payload.action == "under_review":
        app.status = CreativeApplicationStatus.UNDER_REVIEW
        return {"message": "Application marked as under review."}

    elif payload.action == "reject":
        app.status = CreativeApplicationStatus.REJECTED
        app.rejection_reason = (
            payload.rejection_reason
            or payload.notes
            or "Application did not meet our vetting criteria."
        )

        # Lock out any previously provisioned or matching non-admin user
        target_user = None
        if app.provisioned_user_id:
            target_user = await db.scalar(select(User).where(User.id == app.provisioned_user_id))
        if not target_user:
            target_user = await db.scalar(select(User).where(User.email == app.email.lower()))

        if target_user and target_user.role not in (UserRole.SUPER_ADMIN, UserRole.ADMIN):
            target_user.status = AccountStatus.REJECTED

        db.add(
            AdminAuditLog(
                admin_id=admin.id,
                action=AuditAction.USER_REJECTED,
                target_user_id=target_user.id if target_user else None,
                target_resource_type="creative_application",
                target_resource_id=str(app.id),
                description=f"Rejected creative application for {app.email}.",
            )
        )
        await db.flush()

        email_sent = False
        try:
            email_sent = await email_service.send_application_status(
                app.email, app.first_name, "rejected", reason=app.rejection_reason, role="creative"
            )
        except Exception as exc:
            logger.warning(f"Failed to send creative rejection email: {exc}")

        return {
            "message": "Creative application rejected and applicant notified.",
            "email_sent": email_sent,
        }

    elif payload.action == "request_info":
        app.status = CreativeApplicationStatus.MORE_INFO_REQUESTED
        info_note = payload.rejection_reason or payload.notes
        if payload.rejection_reason:
            app.rejection_reason = payload.rejection_reason
        email_sent = False
        try:
            email_sent = await email_service.send_application_status(
                app.email,
                app.first_name,
                "more_info_requested",
                reason=info_note,
                role="creative",
            )
        except Exception as exc:
            logger.warning(f"Failed to send creative info request email: {exc}")
        return {
            "message": "Application marked as needing more information.",
            "email_sent": email_sent,
        }

    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid action.")


@router.delete("/{application_id}")
async def delete_creative_application(application_id: UUID, db: DBSession, admin: AdminUser):
    """Permanently delete a Creative application record (e.g. old/test submissions)."""
    app_obj = await db.scalar(
        select(CreativeApplication).where(CreativeApplication.id == application_id)
    )
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    email = app_obj.email
    await db.delete(app_obj)
    await db.flush()
    return {"message": f"Deleted creative application for {email}.", "deleted_id": str(application_id)}
