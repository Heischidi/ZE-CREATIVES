from datetime import datetime, timezone
from uuid import UUID
from typing import Optional
import httpx

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, update

from app.core.config import settings
from app.core.deps import DBSession, ActiveUser
from app.core.security import (
    verify_password, get_password_hash, create_access_token,
    create_refresh_token, decode_token, hash_token,
    password_reset_token_expiry, create_invitation_token,
)
from app.core.enums import (
    AccountStatus,
    CreativeApplicationStatus,
)
from app.models import (
    User,
    UserInvitation,
    PasswordResetToken,
    CreativeApplication,
    ClientApplication,
    PlatformSetting,
)
from app.schemas.auth import (
    TokenResponse, LoginRequest, RefreshRequest,
    ActivateAccountRequest, PasswordResetRequest, PasswordResetConfirmRequest,
    ChangePasswordRequest, GoogleAuthRequest, GoogleAuthResponse,
)
from app.services.email import email_service
import logging

logger = logging.getLogger(__name__)
router = APIRouter()


async def _get_google_client_id(db: DBSession) -> str:
    if settings.GOOGLE_CLIENT_ID:
        return settings.GOOGLE_CLIENT_ID
    setting_row = await db.scalar(
        select(PlatformSetting).where(PlatformSetting.key == "google_client_id")
    )
    if setting_row and setting_row.value:
        val = setting_row.value
        if isinstance(val, dict):
            return str(val.get("value", "")).strip()
        return str(val).strip()
    return ""


async def _verify_google_token(
    credential: Optional[str],
    access_token: Optional[str],
    expected_client_id: str,
) -> dict:
    """Verify Google OAuth access_token or ID token (credential) with Google's servers."""
    async with httpx.AsyncClient(timeout=15.0) as client:
        if access_token:
            resp = await client.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired Google access token.",
                )
            data = resp.json()
            if not data.get("email"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Google account did not provide an email address.",
                )
            return data

        if credential:
            resp = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": credential},
            )
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired Google ID token.",
                )
            data = resp.json()
            if expected_client_id and data.get("aud") != expected_client_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Google token audience mismatch.",
                )
            if not data.get("email"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Google account did not provide an email address.",
                )
            return data

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Missing Google authentication token.",
    )


@router.get("/google/config")
async def get_google_auth_config(db: DBSession):
    client_id = await _get_google_client_id(db)
    return {
        "client_id": client_id,
        "enabled": bool(client_id),
    }


@router.post("/google", response_model=GoogleAuthResponse)
async def google_auth(payload: GoogleAuthRequest, db: DBSession):
    """
    Authenticate via Google OAuth2 with strict Super Admin vetting enforcement.
    NEVER auto-provisions a User, CreativeProfile, or ClientProfile for unvetted users.
    - Approved existing User (ACTIVE or INVITATION_SENT): logs in & returns JWT tokens.
    - Pending/Under-Review applicant: returns pending_vetting=True (no workspace access).
    - New user (or rejected applicant re-applying): returns needs_onboarding=True with Google info so frontend sends them to the full KYC & portfolio application page.
    """
    client_id = await _get_google_client_id(db)
    google_info = await _verify_google_token(
        credential=payload.credential,
        access_token=payload.access_token,
        expected_client_id=client_id,
    )

    email = str(google_info.get("email", "")).strip().lower()
    given_name = str(google_info.get("given_name") or "").strip()
    family_name = str(google_info.get("family_name") or "").strip()
    full_name = str(google_info.get("name") or "").strip()
    if not given_name and full_name:
        parts = full_name.split(" ", 1)
        given_name = parts[0]
        family_name = parts[1] if len(parts) > 1 else ""
    first_name = given_name or email.split("@")[0].capitalize()
    last_name = family_name or ""
    picture = google_info.get("picture")

    # ─── CASE 1: Existing Approved User ──────────────────────────────────
    result = await db.execute(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    )
    user = result.scalar_one_or_none()

    if user:
        if user.status == AccountStatus.REJECTED:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your application was not approved.",
            )
        if user.status == AccountStatus.SUSPENDED:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account suspended. Contact support.",
            )
        if user.status == AccountStatus.DEACTIVATED:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account deactivated.",
            )

        if user.status == AccountStatus.INVITATION_SENT:
            user.status = AccountStatus.ACTIVE
            # Mark any unused invitations as used since user verified via Google
            inv_res = await db.execute(
                select(UserInvitation).where(
                    UserInvitation.user_id == user.id,
                    UserInvitation.is_used == False,
                )
            )
            for inv in inv_res.scalars().all():
                inv.is_used = True
                inv.used_at = datetime.now(timezone.utc)
        elif user.status == AccountStatus.PENDING_REVIEW:
            return GoogleAuthResponse(
                needs_onboarding=False,
                pending_vetting=True,
                application_status="pending",
                message=(
                    "Your application is currently under review by the Ze: Creatives vetting team. "
                    "You will receive an email once your vetting results are ready."
                ),
                first_name=user.first_name,
                last_name=user.last_name,
                email=user.email,
                avatar_url=user.avatar_url or picture,
            )
        elif user.status != AccountStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account not yet active. Please complete vetting or activation.",
            )

        user.is_email_verified = True
        if picture and not user.avatar_url:
            user.avatar_url = picture
        user.last_login_at = datetime.now(timezone.utc)
        await db.flush()

        access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
        refresh_token = create_refresh_token({"sub": str(user.id)})

        return GoogleAuthResponse(
            needs_onboarding=False,
            pending_vetting=False,
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user_id=str(user.id),
            role=user.role.value,
            status=user.status.value,
            first_name=user.first_name,
            last_name=user.last_name,
            email=user.email,
            username=user.username,
            member_id=user.member_id,
            avatar_url=user.avatar_url,
        )

    # ─── CASE 2: No User Yet — Check Pending Vetting Applications ────────
    latest_creative_app = (
        await db.execute(
            select(CreativeApplication)
            .where(CreativeApplication.email == email)
            .order_by(CreativeApplication.created_at.desc())
        )
    ).scalars().first()
    latest_client_app = (
        await db.execute(
            select(ClientApplication)
            .where(ClientApplication.email == email)
            .order_by(ClientApplication.created_at.desc())
        )
    ).scalars().first()

    latest_app = None
    if latest_creative_app and latest_client_app:
        latest_app = (
            latest_creative_app
            if latest_creative_app.created_at >= latest_client_app.created_at
            else latest_client_app
        )
    else:
        latest_app = latest_creative_app or latest_client_app

    if latest_app and latest_app.status in (
        CreativeApplicationStatus.PENDING,
        CreativeApplicationStatus.UNDER_REVIEW,
        CreativeApplicationStatus.MORE_INFO_REQUESTED,
    ):
        return GoogleAuthResponse(
            needs_onboarding=False,
            pending_vetting=True,
            application_status=latest_app.status.value,
            message=(
                "Your application is currently under review by the Ze: Creatives vetting team. "
                "You will receive an email once your vetting results are ready."
            ),
            first_name=first_name,
            last_name=last_name,
            email=email,
            avatar_url=picture,
        )

    # ─── CASE 3: Brand-New Google User (or Previously Rejected) ──────────
    rejected_status = (
        latest_app.status.value
        if latest_app and latest_app.status == CreativeApplicationStatus.REJECTED
        else None
    )
    return GoogleAuthResponse(
        needs_onboarding=True,
        pending_vetting=False,
        application_status=rejected_status,
        first_name=first_name,
        last_name=last_name,
        email=email,
        avatar_url=picture,
    )


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: DBSession):
    normalized_email = payload.email.lower().strip()
    result = await db.execute(
        select(User).where(User.email == normalized_email, User.deleted_at.is_(None))
    )
    user = result.scalar_one_or_none()

    if not user:
        latest_creative_app = (
            await db.execute(
                select(CreativeApplication)
                .where(CreativeApplication.email == normalized_email)
                .order_by(CreativeApplication.created_at.desc())
            )
        ).scalars().first()
        latest_client_app = (
            await db.execute(
                select(ClientApplication)
                .where(ClientApplication.email == normalized_email)
                .order_by(ClientApplication.created_at.desc())
            )
        ).scalars().first()

        latest_app = None
        if latest_creative_app and latest_client_app:
            latest_app = (
                latest_creative_app
                if latest_creative_app.created_at >= latest_client_app.created_at
                else latest_client_app
            )
        else:
            latest_app = latest_creative_app or latest_client_app

        if latest_app and latest_app.status in (
            CreativeApplicationStatus.PENDING,
            CreativeApplicationStatus.UNDER_REVIEW,
            CreativeApplicationStatus.MORE_INFO_REQUESTED,
        ):
            if latest_app.hashed_password:
                if not verify_password(payload.password, latest_app.hashed_password):
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Invalid email or password.",
                    )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your password is saved! Your application is currently pending Super Admin vetting. You can browse Explore Opportunities while you wait — we'll email you as soon as you're approved.",
                )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your application is currently pending Super Admin vetting. Once approved, click 'Continue with Google' to sign in.",
            )
        if latest_app and latest_app.status == CreativeApplicationStatus.REJECTED:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your application was not approved. Please check your email for vetting feedback.",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.hashed_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account was registered with Google and has no separate password set. Please click 'Continue with Google' above to sign in (or use your activation email link).",
        )
    if not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if user.status == AccountStatus.REJECTED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your application was not approved.")
    if user.status == AccountStatus.SUSPENDED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account suspended. Contact support.")
    if user.status == AccountStatus.DEACTIVATED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account deactivated.")
    if user.status == AccountStatus.PENDING_REVIEW:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your password is saved, and your application is currently pending Super Admin vetting. You can browse Explore Opportunities while you wait — we'll email you once approved.",
        )
    if user.status == AccountStatus.INVITATION_SENT:
        user.status = AccountStatus.ACTIVE
        user.is_email_verified = True
        inv_res = await db.execute(
            select(UserInvitation).where(
                UserInvitation.user_id == user.id,
                UserInvitation.is_used == False,
            )
        )
        for inv in inv_res.scalars().all():
            inv.is_used = True
            inv.used_at = datetime.now(timezone.utc)
    elif user.status != AccountStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account not yet active. Please complete account activation.",
        )

    access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
    refresh_token = create_refresh_token({"sub": str(user.id)})

    await db.execute(
        update(User).where(User.id == user.id).values(last_login_at=datetime.now(timezone.utc))
    )

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user_id=str(user.id),
        role=user.role.value,
        status=user.status.value,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        username=user.username,
        member_id=user.member_id,
        avatar_url=user.avatar_url,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(payload: RefreshRequest, db: DBSession):
    from jose import JWTError
    try:
        token_data = decode_token(payload.refresh_token)
        if token_data.get("type") != "refresh":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type.")
        user_id = token_data.get("sub")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")

    result = await db.execute(
        select(User).where(User.id == UUID(user_id), User.deleted_at.is_(None))
    )
    user = result.scalar_one_or_none()
    if not user or user.status != AccountStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive.")

    access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
    new_refresh_token = create_refresh_token({"sub": str(user.id)})

    return TokenResponse(
        access_token=access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        user_id=str(user.id),
        role=user.role.value,
        status=user.status.value,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        username=user.username,
        member_id=user.member_id,
        avatar_url=user.avatar_url,
    )


@router.post("/activate")
async def activate_account(payload: ActivateAccountRequest, db: DBSession):
    """Creative/client activates their account using the invitation token."""
    token_hash = hash_token(payload.token)

    result = await db.execute(
        select(UserInvitation).where(
            UserInvitation.token_hash == token_hash,
            UserInvitation.is_used == False,
        )
    )
    invitation = result.scalar_one_or_none()

    if not invitation:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired invitation link.")
    if invitation.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation link has expired.")

    result = await db.execute(select(User).where(User.id == invitation.user_id))
    user = result.scalar_one_or_none()
    if not user or user.status != AccountStatus.INVITATION_SENT:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid invitation state.")

    user.hashed_password = get_password_hash(payload.password)
    user.status = AccountStatus.ACTIVE
    user.is_email_verified = True
    invitation.is_used = True
    invitation.used_at = datetime.now(timezone.utc)

    return {"message": "Account activated successfully. You can now log in."}


@router.post("/forgot-password")
async def forgot_password(payload: PasswordResetRequest, db: DBSession):
    result = await db.execute(select(User).where(User.email == payload.email.lower()))
    user = result.scalar_one_or_none()

    if user and user.status == AccountStatus.ACTIVE:
        raw_token, token_hash = create_invitation_token()
        reset_token = PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=password_reset_token_expiry(),
        )
        db.add(reset_token)
        await email_service.send_password_reset(user.email, user.first_name, raw_token)

    return {"message": "If that email is associated with an active account, you'll receive reset instructions."}


@router.post("/reset-password")
async def reset_password(payload: PasswordResetConfirmRequest, db: DBSession):
    token_hash = hash_token(payload.token)
    result = await db.execute(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.is_used == False,
        )
    )
    reset_token = result.scalar_one_or_none()

    if not reset_token or reset_token.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset link.")

    result = await db.execute(select(User).where(User.id == reset_token.user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User not found.")

    user.hashed_password = get_password_hash(payload.new_password)
    reset_token.is_used = True
    reset_token.used_at = datetime.now(timezone.utc)

    return {"message": "Password reset successfully. You can now log in."}


@router.post("/change-password")
async def change_password(payload: ChangePasswordRequest, current_user: ActiveUser, db: DBSession):
    if not current_user.hashed_password or not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    current_user.hashed_password = get_password_hash(payload.new_password)
    return {"message": "Password changed successfully."}


@router.get("/me")
async def get_me(current_user: ActiveUser):
    return {
        "id": str(current_user.id),
        "email": current_user.email,
        "username": current_user.username,
        "member_id": current_user.member_id,
        "first_name": current_user.first_name,
        "last_name": current_user.last_name,
        "role": current_user.role.value,
        "status": current_user.status.value,
        "avatar_url": current_user.avatar_url,
        "is_email_verified": current_user.is_email_verified,
    }
