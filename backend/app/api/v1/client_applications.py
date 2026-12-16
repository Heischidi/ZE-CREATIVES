from uuid import UUID
from typing import Optional
from datetime import datetime, timezone
import logging

from fastapi import APIRouter, HTTPException, status, Query
from sqlalchemy import select, func
from pydantic import BaseModel, EmailStr, Field

from app.core.deps import DBSession, AdminUser
from app.core.enums import CreativeApplicationStatus, AccountStatus, UserRole, AuditAction
from app.core.identity import (
    validate_username,
    is_username_available,
    ensure_unique_username,
    generate_unique_member_id,
)
from app.models import ClientApplication, User, UserInvitation, ClientProfile, AdminAuditLog
from app.core.security import create_invitation_token, invitation_token_expiry, get_password_hash
from app.core.config import settings
from app.services.email import email_service

logger = logging.getLogger(__name__)
router = APIRouter()


class ClientApplicationCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    username: Optional[str] = Field(None, min_length=3, max_length=30)
    password: Optional[str] = Field(None, min_length=8, max_length=128)
    phone: Optional[str] = None
    organisation_name: Optional[str] = Field(None, max_length=200)
    industry: Optional[str] = None
    website: Optional[str] = None
    company_size: Optional[str] = None
    location: Optional[str] = None
    portfolio_links: Optional[list[str]] = None
    former_projects: Optional[list[dict]] = None
    supporting_documents: Optional[list[dict]] = None
    intended_use: Optional[str] = None
    additional_notes: Optional[str] = None


class ReviewClientApplicationRequest(BaseModel):
    action: str  # "approve", "reject", "under_review", "request_info"
    notes: Optional[str] = None
    rejection_reason: Optional[str] = None


@router.post("", status_code=status.HTTP_201_CREATED)
@router.post("/", status_code=status.HTTP_201_CREATED, include_in_schema=False)
async def submit_client_application(payload: ClientApplicationCreate, db: DBSession):
    """
    Public endpoint — clients submit access request for Super Admin vetting.
    Does NOT create an active user account or workspace directly.
    """
    normalized_email = payload.email.lower().strip()

    user_exists = await db.scalar(select(User).where(User.email == normalized_email))
    if user_exists and user_exists.status in (AccountStatus.ACTIVE, AccountStatus.INVITATION_SENT):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An approved account with this email already exists. Please sign in.",
        )

    existing_pending = await db.scalar(
        select(ClientApplication).where(
            ClientApplication.email == normalized_email,
            ClientApplication.status.in_([
                CreativeApplicationStatus.PENDING,
                CreativeApplicationStatus.UNDER_REVIEW,
                CreativeApplicationStatus.MORE_INFO_REQUESTED,
            ]),
        )
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A pending application with this email already exists.",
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
    resolved_org_name = (
        (payload.organisation_name or "").strip()
        or f"{payload.first_name.strip()} {payload.last_name.strip()}"
    )

    app_obj = ClientApplication(
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        email=normalized_email,
        username=clean_username,
        hashed_password=hashed_pw,
        phone=payload.phone,
        organisation_name=resolved_org_name,
        industry=payload.industry,
        website=payload.website,
        company_size=payload.company_size,
        location=payload.location,
        portfolio_links=payload.portfolio_links,
        former_projects=payload.former_projects,
        supporting_documents=payload.supporting_documents,
        intended_use=payload.intended_use,
        additional_notes=payload.additional_notes,
        status=CreativeApplicationStatus.PENDING,
    )
    db.add(app_obj)
    await db.flush()

    email_sent = False
    try:
        email_sent = await email_service.send_application_received(
            app_obj.email, app_obj.first_name, role="client"
        )
    except Exception as exc:
        logger.warning(f"Failed to send client acknowledgement email: {exc}")

    return {
        "message": "Client application submitted for vetting. You will receive an email once our team reviews your details.",
        "application_id": str(app_obj.id),
        "email_sent": email_sent,
    }


@router.get("")
@router.get("/", include_in_schema=False)
async def list_client_applications(
    db: DBSession,
    admin: AdminUser,
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    query = select(ClientApplication)
    if status_filter:
        query = query.where(ClientApplication.status == status_filter)
    if search:
        query = query.where(
            ClientApplication.email.ilike(f"%{search}%")
            | ClientApplication.organisation_name.ilike(f"%{search}%")
            | ClientApplication.first_name.ilike(f"%{search}%")
            | ClientApplication.last_name.ilike(f"%{search}%")
        )

    total_res = await db.execute(select(func.count()).select_from(query.subquery()))
    total = total_res.scalar()

    result = await db.execute(
        query.order_by(ClientApplication.created_at.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    items = result.scalars().all()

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
                "organisation_name": a.organisation_name,
                "industry": a.industry,
                "website": a.website,
                "company_size": a.company_size,
                "location": a.location,
                "portfolio_links": a.portfolio_links or [],
                "former_projects": a.former_projects or [],
                "supporting_documents": a.supporting_documents or [],
                "intended_use": a.intended_use,
                "additional_notes": a.additional_notes,
                "review_notes": a.review_notes,
                "rejection_reason": a.rejection_reason,
                "status": a.status.value if hasattr(a.status, "value") else str(a.status),
                "created_at": a.created_at.isoformat() if a.created_at else None,
                "reviewed_at": a.reviewed_at.isoformat() if a.reviewed_at else None,
            }
            for a in items
        ],
    }


@router.get("/{application_id}")
async def get_client_application(application_id: UUID, db: DBSession, admin: AdminUser):
    res = await db.execute(select(ClientApplication).where(ClientApplication.id == application_id))
    app_obj = res.scalar_one_or_none()
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    return {
        "id": str(app_obj.id),
        "first_name": app_obj.first_name,
        "last_name": app_obj.last_name,
        "email": app_obj.email,
        "username": app_obj.username,
        "phone": app_obj.phone,
        "organisation_name": app_obj.organisation_name,
        "industry": app_obj.industry,
        "website": app_obj.website,
        "company_size": app_obj.company_size,
        "location": app_obj.location,
        "portfolio_links": app_obj.portfolio_links or [],
        "former_projects": app_obj.former_projects or [],
        "supporting_documents": app_obj.supporting_documents or [],
        "intended_use": app_obj.intended_use,
        "additional_notes": app_obj.additional_notes,
        "status": app_obj.status.value if hasattr(app_obj.status, "value") else str(app_obj.status),
        "review_notes": app_obj.review_notes,
        "rejection_reason": app_obj.rejection_reason,
        "reviewed_at": app_obj.reviewed_at.isoformat() if app_obj.reviewed_at else None,
        "created_at": app_obj.created_at.isoformat() if app_obj.created_at else None,
    }


@router.post("/{application_id}/review")
async def review_client_application(
    application_id: UUID,
    payload: ReviewClientApplicationRequest,
    db: DBSession,
    admin: AdminUser,
):
    res = await db.execute(select(ClientApplication).where(ClientApplication.id == application_id))
    app_obj = res.scalar_one_or_none()
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    now = datetime.now(timezone.utc)
    app_obj.reviewed_by_id = admin.id
    app_obj.reviewed_at = now
    if payload.notes is not None:
        app_obj.review_notes = payload.notes

    if payload.action == "approve":
        if app_obj.status == CreativeApplicationStatus.APPROVED and app_obj.provisioned_user_id:
            return {
                "message": f"Client application for {app_obj.email} is already approved.",
                "user_id": str(app_obj.provisioned_user_id),
            }

        app_obj.status = CreativeApplicationStatus.APPROVED
        app_obj.rejection_reason = None

        existing_user = (
            await db.execute(select(User).where(User.email == app_obj.email.lower(), User.deleted_at.is_(None)))
        ).scalar_one_or_none()
        if existing_user:
            new_user = existing_user
            if new_user.role not in (UserRole.SUPER_ADMIN, UserRole.ADMIN):
                new_user.role = UserRole.CLIENT
                if app_obj.hashed_password:
                    new_user.hashed_password = app_obj.hashed_password
                    new_user.status = AccountStatus.ACTIVE
                    new_user.is_email_verified = True
                elif new_user.status != AccountStatus.ACTIVE:
                    new_user.status = AccountStatus.INVITATION_SENT
            if not new_user.username:
                new_user.username = await ensure_unique_username(
                    db, app_obj.username, app_obj.first_name, app_obj.last_name, app_obj.email, exclude_user_id=new_user.id
                )
            if not new_user.member_id:
                new_user.member_id = await generate_unique_member_id(db, UserRole.CLIENT)
        else:
            assigned_username = await ensure_unique_username(
                db, app_obj.username, app_obj.first_name, app_obj.last_name, app_obj.email
            )
            assigned_member_id = await generate_unique_member_id(db, UserRole.CLIENT)
            new_user = User(
                email=app_obj.email.lower(),
                username=assigned_username,
                member_id=assigned_member_id,
                hashed_password=app_obj.hashed_password,
                first_name=app_obj.first_name,
                last_name=app_obj.last_name,
                phone=app_obj.phone,
                role=UserRole.CLIENT,
                status=AccountStatus.ACTIVE if app_obj.hashed_password else AccountStatus.INVITATION_SENT,
                is_email_verified=bool(app_obj.hashed_password),
            )
            db.add(new_user)
            await db.flush()

        app_obj.provisioned_user_id = new_user.id

        existing_profile = (
            await db.execute(select(ClientProfile).where(ClientProfile.user_id == new_user.id))
        ).scalar_one_or_none()
        if not existing_profile:
            client_profile = ClientProfile(
                user_id=new_user.id,
                organisation_name=app_obj.organisation_name,
                industry=app_obj.industry,
                company_size=app_obj.company_size,
                website_url=app_obj.website,
                location=app_obj.location,
                description=app_obj.intended_use,
                is_verified=True,
                onboarding_completed=True,
            )
            db.add(client_profile)

        raw_token, token_hash = create_invitation_token()
        invitation = UserInvitation(
            user_id=new_user.id,
            token_hash=token_hash,
            expires_at=invitation_token_expiry(),
            invited_by_id=admin.id,
        )
        db.add(invitation)

        db.add(
            AdminAuditLog(
                admin_id=admin.id,
                action=AuditAction.USER_APPROVED,
                target_user_id=new_user.id,
                target_resource_type="client_application",
                target_resource_id=str(app_obj.id),
                description=f"Approved client application for {app_obj.organisation_name} ({app_obj.email})",
            )
        )
        await db.flush()

        email_sent = False
        try:
            email_sent = await email_service.send_invitation(
                to_email=new_user.email,
                first_name=new_user.first_name,
                raw_token=raw_token,
                role="client",
                username=new_user.username,
                member_id=new_user.member_id,
                has_password=bool(new_user.hashed_password),
            )
        except Exception as exc:
            logger.warning(f"Failed to send client approval emails: {exc}")

        activation_url = f"{settings.frontend_url}/activate?token={raw_token}"
        return {
            "message": "Client application approved, workspace created, and invitation sent.",
            "user_id": str(new_user.id),
            "username": new_user.username,
            "member_id": new_user.member_id,
            "activation_url": activation_url,
            "email_sent": email_sent,
        }

    elif payload.action == "reject":
        app_obj.status = CreativeApplicationStatus.REJECTED
        app_obj.rejection_reason = (
            payload.rejection_reason
            or payload.notes
            or "Application did not meet our current requirements."
        )

        # Lock out any previously provisioned or matching non-admin user
        target_user = None
        if app_obj.provisioned_user_id:
            target_user = await db.scalar(select(User).where(User.id == app_obj.provisioned_user_id))
        if not target_user:
            target_user = await db.scalar(select(User).where(User.email == app_obj.email.lower()))

        if target_user and target_user.role not in (UserRole.SUPER_ADMIN, UserRole.ADMIN):
            target_user.status = AccountStatus.REJECTED

        db.add(
            AdminAuditLog(
                admin_id=admin.id,
                action=AuditAction.USER_REJECTED,
                target_user_id=target_user.id if target_user else None,
                target_resource_type="client_application",
                target_resource_id=str(app_obj.id),
                description=f"Rejected client application for {app_obj.organisation_name} ({app_obj.email})",
            )
        )
        await db.flush()

        email_sent = False
        try:
            email_sent = await email_service.send_application_status(
                app_obj.email,
                app_obj.first_name,
                "rejected",
                reason=app_obj.rejection_reason,
                role="client",
            )
        except Exception as exc:
            logger.warning(f"Failed to send client rejection email: {exc}")

        return {
            "message": "Client application rejected and applicant notified.",
            "email_sent": email_sent,
        }

    elif payload.action == "under_review":
        app_obj.status = CreativeApplicationStatus.UNDER_REVIEW
        return {"message": "Client application marked as under review."}

    elif payload.action == "request_info":
        app_obj.status = CreativeApplicationStatus.MORE_INFO_REQUESTED
        info_note = payload.rejection_reason or payload.notes
        if payload.rejection_reason:
            app_obj.rejection_reason = payload.rejection_reason
        email_sent = False
        try:
            email_sent = await email_service.send_application_status(
                app_obj.email,
                app_obj.first_name,
                "more_info_requested",
                reason=info_note,
                role="client",
            )
        except Exception as exc:
            logger.warning(f"Failed to send client info request email: {exc}")
        return {
            "message": "Client application marked as needing more information.",
            "email_sent": email_sent,
        }

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid action.")


@router.delete("/{application_id}")
async def delete_client_application(application_id: UUID, db: DBSession, admin: AdminUser):
    """Permanently delete a Client application record (e.g. old/test submissions)."""
    app_obj = await db.scalar(
        select(ClientApplication).where(ClientApplication.id == application_id)
    )
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    email = app_obj.email
    await db.delete(app_obj)
    await db.flush()
    return {"message": f"Deleted client application for {email}.", "deleted_id": str(application_id)}
