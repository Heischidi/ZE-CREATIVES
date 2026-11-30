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
    UserRole,
    AvailabilityStatus,
    CreativeApplicationStatus,
)
from app.models import (
    User,
    UserInvitation,
    PasswordResetToken,
    CreativeProfile,
    ClientProfile,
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
    Authenticate or register a user via Google OAuth2.
    - Existing user: logs them in immediately (and activates if invitation was sent).
    - New user without `role`: returns `needs_onboarding=True` with pre-filled Google user info so the frontend can ask whether they are a Creative or Client.
    - New user with `role` ('creative' or 'client'): creates the active User, Profile, and Application record and returns JWT tokens.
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
    last_name = family_name or "Creative"
    picture = google_info.get("picture")

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    # ─── CASE 1: Existing User (Google Login) ─────────────────────────────
    if user:
        if user.status == AccountStatus.REJECTED:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your application was not approved.")
        if user.status == AccountStatus.SUSPENDED:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account suspended. Contact support.")
        if user.status == AccountStatus.DEACTIVATED:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account deactivated.")

        if user.status != AccountStatus.ACTIVE:
            user.status = AccountStatus.ACTIVE

        user.is_email_verified = True
        if picture and not user.avatar_url:
            user.avatar_url = picture
        user.last_login_at = datetime.now(timezone.utc)
        await db.flush()

        access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
        refresh_token = create_refresh_token({"sub": str(user.id)})

        return GoogleAuthResponse(
            needs_onboarding=False,
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user_id=str(user.id),
            role=user.role.value,
            status=user.status.value,
            first_name=user.first_name,
            last_name=user.last_name,
            email=user.email,
            avatar_url=user.avatar_url,
        )

    # ─── CASE 2: New User (Google Sign-Up) ────────────────────────────────
    requested_role = (payload.role or "").strip().lower()
    if requested_role not in ("creative", "client"):
        return GoogleAuthResponse(
            needs_onboarding=True,
            first_name=first_name,
            last_name=last_name,
            email=email,
            avatar_url=picture,
        )

    user_role = UserRole.CREATIVE if requested_role == "creative" else UserRole.CLIENT
    new_user = User(
        email=email,
        hashed_password=None,
        first_name=first_name,
        last_name=last_name,
        role=user_role,
        status=AccountStatus.ACTIVE,
        is_email_verified=True,
        avatar_url=picture,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(new_user)
    await db.flush()

    if user_role == UserRole.CREATIVE:
        headline = (payload.professional_headline or "Creative Professional").strip()
        profile = CreativeProfile(
            user_id=new_user.id,
            professional_headline=headline,
            availability=AvailabilityStatus.AVAILABLE,
            is_public=True,
            onboarding_completed=True,
            onboarding_step=7,
        )
        db.add(profile)

        existing_app = await db.scalar(
            select(CreativeApplication).where(CreativeApplication.email == email)
        )
        if not existing_app:
            db.add(
                CreativeApplication(
                    first_name=first_name,
                    last_name=last_name,
                    email=email,
                    professional_headline=headline,
                    status=CreativeApplicationStatus.APPROVED,
                    review_notes="Registered via Google OAuth Sign-Up",
                    reviewed_at=datetime.now(timezone.utc),
                )
            )
        else:
            existing_app.status = CreativeApplicationStatus.APPROVED
    else:
        org_name = (payload.organisation_name or f"{first_name} {last_name} Studio").strip()
        profile = ClientProfile(
            user_id=new_user.id,
            organisation_name=org_name,
            is_verified=True,
            onboarding_completed=True,
        )
        db.add(profile)

        existing_capp = await db.scalar(
            select(ClientApplication).where(ClientApplication.email == email)
        )
        if not existing_capp:
            db.add(
                ClientApplication(
                    first_name=first_name,
                    last_name=last_name,
                    email=email,
                    organisation_name=org_name,
                    status=CreativeApplicationStatus.APPROVED,
                    review_notes="Registered via Google OAuth Sign-Up",
                    reviewed_at=datetime.now(timezone.utc),
                )
            )
        else:
            existing_capp.status = CreativeApplicationStatus.APPROVED

    await db.flush()

    access_token = create_access_token({"sub": str(new_user.id), "role": new_user.role.value})
    refresh_token = create_refresh_token({"sub": str(new_user.id)})

    return GoogleAuthResponse(
        needs_onboarding=False,
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user_id=str(new_user.id),
        role=new_user.role.value,
        status=new_user.status.value,
        first_name=new_user.first_name,
        last_name=new_user.last_name,
        email=new_user.email,
        avatar_url=new_user.avatar_url,
    )


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: DBSession):
    result = await db.execute(select(User).where(User.email == payload.email.lower()))
    user = result.scalar_one_or_none()

    if not user or not user.hashed_password:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")
    if not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")
    if user.status == AccountStatus.REJECTED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your application was not approved.")
    if user.status == AccountStatus.SUSPENDED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account suspended. Contact support.")
    if user.status == AccountStatus.DEACTIVATED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account deactivated.")
    if user.status not in (AccountStatus.ACTIVE,):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account not yet active. Please complete account activation.",
        )

    access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
    refresh_token = create_refresh_token({"sub": str(user.id)})

    # Update last login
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

    result = await db.execute(select(User).where(User.id == UUID(user_id)))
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

    # Get the user
    result = await db.execute(select(User).where(User.id == invitation.user_id))
    user = result.scalar_one_or_none()
    if not user or user.status != AccountStatus.INVITATION_SENT:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid invitation state.")

    # Set password and activate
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

    # Always return success to prevent email enumeration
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
        "first_name": current_user.first_name,
        "last_name": current_user.last_name,
        "role": current_user.role.value,
        "status": current_user.status.value,
        "avatar_url": current_user.avatar_url,
        "is_email_verified": current_user.is_email_verified,
    }
