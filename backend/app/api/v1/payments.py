"""
Payments & Project Agreements API — Two-stream Paystack integration.

Streams:
  1. Work Funds: Project funding paid by the client and disbursed directly to the
     creative's bank account so they can execute the work.
  2. Main Pay: The creative's service fee / compensation (kept separate from Work Funds).
"""
import logging
import secrets
from datetime import datetime, timezone
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import joinedload, selectinload

from app.core.config import settings
from app.core.deps import ActiveUser, AdminUser, ClientUser, CreativeUser, DBSession
from app.core.enums import AuditAction, NotificationType, PaymentStatus, UserRole
from app.core.moderation import assert_no_contact_info
from app.models import (
    AdminAuditLog,
    ClientProfile,
    Conversation,
    ConversationParticipant,
    CreativeProfile,
    Message,
    Notification,
    Payment,
    ProjectAgreement,
    User,
)
from app.services.email import email_service
from app.services.paystack import paystack_service

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── Schemas ──────────────────────────────────────────────────────────────────

class PayoutAccountRequest(BaseModel):
    bank_name: str = Field(min_length=2, max_length=120)
    bank_code: str = Field(min_length=2, max_length=30)
    account_number: str = Field(min_length=10, max_length=10)
    account_name: str = Field(min_length=2, max_length=200)


class AgreeRequest(BaseModel):
    title: Optional[str] = Field(None, max_length=255)
    deliverables: Optional[str] = Field(None, max_length=3000)
    work_funds_amount: Optional[float] = Field(None, ge=0)
    main_pay_amount: Optional[float] = Field(None, ge=0)
    confirm_existing: bool = False


class InitializePaymentRequest(BaseModel):
    payment_type: Literal["work_funds", "main_pay", "both"]


class DisbursePaymentRequest(BaseModel):
    payment_type: Literal["work_funds", "main_pay"]
    mode: Literal["paystack", "manual"] = "paystack"
    notes: Optional[str] = Field(None, max_length=1000)


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _format_ngn(amount: float) -> str:
    return f"₦{(amount or 0):,.0f}"


def _serialize_agreement(
    ag: ProjectAgreement,
    creative_profile: Optional[CreativeProfile] = None,
    client_profile: Optional[ClientProfile] = None,
) -> dict:
    cl_user = ag.client_user
    cr_user = ag.creative_user
    cp = creative_profile
    clp = client_profile
    return {
        "id": str(ag.id),
        "conversation_id": str(ag.conversation_id),
        "client_user_id": str(ag.client_user_id),
        "creative_user_id": str(ag.creative_user_id),
        "proposed_by_user_id": str(ag.proposed_by_user_id),
        "title": ag.title,
        "deliverables": ag.deliverables,
        "currency": ag.currency or "NGN",
        "work_funds_amount": float(ag.work_funds_amount or 0.0),
        "main_pay_amount": float(ag.main_pay_amount or 0.0),
        "total_amount": float((ag.work_funds_amount or 0.0) + (ag.main_pay_amount or 0.0)),
        "client_agreed": bool(ag.client_agreed),
        "client_agreed_at": ag.client_agreed_at.isoformat() if ag.client_agreed_at else None,
        "creative_agreed": bool(ag.creative_agreed),
        "creative_agreed_at": ag.creative_agreed_at.isoformat() if ag.creative_agreed_at else None,
        "status": ag.status,
        "super_admin_notified_at": ag.super_admin_notified_at.isoformat() if ag.super_admin_notified_at else None,
        "work_funds_status": ag.work_funds_status,
        "work_funds_paystack_ref": ag.work_funds_paystack_ref,
        "work_funds_paid_at": ag.work_funds_paid_at.isoformat() if ag.work_funds_paid_at else None,
        "work_funds_transfer_code": ag.work_funds_transfer_code,
        "work_funds_disbursed_at": ag.work_funds_disbursed_at.isoformat() if ag.work_funds_disbursed_at else None,
        "main_pay_status": ag.main_pay_status,
        "main_pay_paystack_ref": ag.main_pay_paystack_ref,
        "main_pay_paid_at": ag.main_pay_paid_at.isoformat() if ag.main_pay_paid_at else None,
        "main_pay_transfer_code": ag.main_pay_transfer_code,
        "main_pay_disbursed_at": ag.main_pay_disbursed_at.isoformat() if ag.main_pay_disbursed_at else None,
        "admin_notes": ag.admin_notes,
        "created_at": ag.created_at.isoformat() if ag.created_at else None,
        "updated_at": ag.updated_at.isoformat() if ag.updated_at else None,
        "client": {
            "user_id": str(cl_user.id),
            "name": f"{cl_user.first_name} {cl_user.last_name}".strip(),
            "email": cl_user.email,
            "organisation_name": clp.organisation_name if clp else None,
        } if cl_user else None,
        "creative": {
            "user_id": str(cr_user.id),
            "name": f"{cr_user.first_name} {cr_user.last_name}".strip(),
            "email": cr_user.email,
            "username": cr_user.username,
            "member_id": cr_user.member_id,
            "has_payout_account": bool(cp and cp.payout_account_number and cp.payout_bank_code),
            "payout_bank_name": cp.payout_bank_name if cp else None,
            "payout_bank_code": cp.payout_bank_code if cp else None,
            "payout_account_number": cp.payout_account_number if cp else None,
            "payout_account_name": cp.payout_account_name if cp else None,
            "has_recipient_code": bool(cp and cp.paystack_recipient_code),
        } if cr_user else None,
    }


async def _get_super_admins(db: DBSession) -> list[User]:
    res = await db.execute(
        select(User).where(User.role == UserRole.SUPER_ADMIN, User.deleted_at.is_(None))
    )
    admins = list(res.scalars().all())
    if not admins:
        res_fallback = await db.execute(
            select(User).where(User.role == UserRole.ADMIN, User.deleted_at.is_(None))
        )
        admins = list(res_fallback.scalars().all())
    return admins


async def _notify_agreement_mutually_confirmed(
    db: DBSession,
    ag: ProjectAgreement,
    client_user: User,
    creative_user: User,
    client_profile: Optional[ClientProfile],
) -> None:
    """Post summary in chat, notify both parties, and alert all Super Admins via app + email."""
    cl_name = f"{client_user.first_name} {client_user.last_name}".strip() or client_user.email
    cl_org = client_profile.organisation_name if client_profile else None
    cr_name = f"{creative_user.first_name} {creative_user.last_name}".strip() or creative_user.email

    summary_text = (
        f"✓ MUTUAL AGREEMENT CONFIRMED — '{ag.title}'\n"
        f"Work Funds (direct to creative): {_format_ngn(ag.work_funds_amount)} | "
        f"Main Pay (creative fee): {_format_ngn(ag.main_pay_amount)} | "
        f"Total: {_format_ngn(ag.work_funds_amount + ag.main_pay_amount)}.\n"
        f"Super Admin has been notified."
    )
    db.add(
        Message(
            conversation_id=ag.conversation_id,
            sender_id=ag.proposed_by_user_id,
            content=summary_text,
        )
    )
    ag_conv = await db.get(Conversation, ag.conversation_id)
    if ag_conv:
        ag_conv.last_message_at = datetime.now(timezone.utc)

    # Notify both participants
    db.add(
        Notification(
            user_id=client_user.id,
            type=NotificationType.NEW_MESSAGE,
            title=f"Agreement Confirmed: {ag.title}",
            message=f"You and {cr_name} agreed on terms. Proceed to Paystack payment when ready.",
            data={"conversation_id": str(ag.conversation_id), "agreement_id": str(ag.id)},
        )
    )
    db.add(
        Notification(
            user_id=creative_user.id,
            type=NotificationType.NEW_MESSAGE,
            title=f"Agreement Confirmed: {ag.title}",
            message=f"You and {cl_name} agreed on terms. Super Admin has been notified.",
            data={"conversation_id": str(ag.conversation_id), "agreement_id": str(ag.id)},
        )
    )

    # Notify Super Admins in-app + email
    super_admins = await _get_super_admins(db)
    for sa in super_admins:
        db.add(
            Notification(
                user_id=sa.id,
                type=NotificationType.ANNOUNCEMENT,
                title=f"New Agreement: {ag.title}",
                message=(
                    f"{cl_name}{f' ({cl_org})' if cl_org else ''} & {cr_name} agreed — "
                    f"Work Funds: {_format_ngn(ag.work_funds_amount)}, Main Pay: {_format_ngn(ag.main_pay_amount)}."
                ),
                data={
                    "agreement_id": str(ag.id),
                    "conversation_id": str(ag.conversation_id),
                    "client_user_id": str(client_user.id),
                    "creative_user_id": str(creative_user.id),
                    "work_funds_amount": ag.work_funds_amount,
                    "main_pay_amount": ag.main_pay_amount,
                },
            )
        )
        try:
            await email_service.send_agreement_super_admin_notification(
                to_email=sa.email,
                project_title=ag.title,
                deliverables=ag.deliverables,
                client_name=cl_name,
                client_org=cl_org,
                client_email=client_user.email,
                creative_name=cr_name,
                creative_email=creative_user.email,
                creative_member_id=creative_user.member_id,
                work_funds_amount=float(ag.work_funds_amount or 0.0),
                main_pay_amount=float(ag.main_pay_amount or 0.0),
                currency=ag.currency or "NGN",
            )
        except Exception as exc:
            logger.warning(f"[AGREEMENT] Failed emailing Super Admin {sa.email}: {exc}")


async def _mark_payment_paid_idempotent(
    db: DBSession,
    reference: str,
    verified_amount_kobo: Optional[int] = None,
) -> tuple[Optional[ProjectAgreement], Optional[str], bool]:
    """
    Idempotently mark a Paystack payment & corresponding agreement stream as 'paid'.
    Returns (agreement, payment_type, newly_marked).
    """
    pay_res = await db.execute(
        select(Payment).where(Payment.external_payment_id == reference)
    )
    payment = pay_res.scalar_one_or_none()
    if not payment:
        return None, None, False

    meta = payment.meta_data or {}
    agreement_id = meta.get("agreement_id")
    payment_type = meta.get("payment_type")

    if verified_amount_kobo is not None:
        expected_kobo = int(round((payment.amount or 0.0) * 100))
        if verified_amount_kobo < expected_kobo:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Verified Paystack amount is less than expected.",
            )

    ag: Optional[ProjectAgreement] = None
    if agreement_id:
        ag_res = await db.execute(
            select(ProjectAgreement)
            .options(
                joinedload(ProjectAgreement.client_user),
                joinedload(ProjectAgreement.creative_user),
            )
            .where(ProjectAgreement.id == UUID(str(agreement_id)))
        )
        ag = ag_res.scalar_one_or_none()

    if payment.status == PaymentStatus.COMPLETED:
        return ag, payment_type, False

    now = datetime.now(timezone.utc)
    payment.status = PaymentStatus.COMPLETED

    if ag and payment_type in ("work_funds", "main_pay", "both"):
        if payment_type == "work_funds":
            ag.work_funds_status = "paid"
            ag.work_funds_paid_at = now
            label = "Work Funds"
            amount = float(ag.work_funds_amount or 0.0)
        elif payment_type == "main_pay":
            ag.main_pay_status = "paid"
            ag.main_pay_paid_at = now
            label = "Main Pay"
            amount = float(ag.main_pay_amount or 0.0)
        else:
            ag.work_funds_status = "paid"
            ag.work_funds_paid_at = now
            ag.main_pay_status = "paid"
            ag.main_pay_paid_at = now
            label = "Work Funds & Main Pay"
            amount = float((ag.work_funds_amount or 0.0) + (ag.main_pay_amount or 0.0))

        if ag.status == "mutually_agreed":
            ag.status = "in_progress"

        # Optional automatic disbursement for Work Funds ONLY (Main Pay stays separate)
        if (
            payment_type in ("work_funds", "both")
            and float(ag.work_funds_amount or 0.0) > 0
            and settings.PAYSTACK_AUTO_DISBURSE_WORK_FUNDS
            and paystack_service.is_configured
        ):
            cp_res = await db.execute(
                select(CreativeProfile).where(CreativeProfile.user_id == ag.creative_user_id)
            )
            cp = cp_res.scalar_one_or_none()
            if cp and cp.paystack_recipient_code:
                try:
                    t_ref = f"ZE-TRF-WF-{secrets.token_hex(6).upper()}"
                    t_data = await paystack_service.initiate_transfer(
                        amount_ngn=float(ag.work_funds_amount or 0.0),
                        recipient_code=cp.paystack_recipient_code,
                        reason=f"Work Funds: {ag.title}",
                        reference=t_ref,
                    )
                    ag.work_funds_status = "disbursed"
                    ag.work_funds_transfer_code = t_data.get("transfer_code") or t_ref
                    ag.work_funds_disbursed_at = now
                except Exception as exc:
                    logger.warning(f"[PAYSTACK] Auto-disburse work funds failed: {exc}")

        # Notify creative, client, and Super Admins
        status_note = (
            f"Work Funds: {ag.work_funds_status}, Main Pay: {ag.main_pay_status}."
            if payment_type == "both"
            else f"Status: {ag.work_funds_status if payment_type == 'work_funds' else ag.main_pay_status}."
        )
        for uid, msg in (
            (
                ag.client_user_id,
                f"Your {label} payment ({_format_ngn(amount)}) for '{ag.title}' was confirmed via Paystack.",
            ),
            (
                ag.creative_user_id,
                f"{label} payment ({_format_ngn(amount)}) for '{ag.title}' has been paid by the client.",
            ),
        ):
            db.add(
                Notification(
                    user_id=uid,
                    type=NotificationType.NEW_MESSAGE,
                    title=f"{label} Paid: {ag.title}",
                    message=msg,
                    data={"agreement_id": str(ag.id), "payment_type": payment_type},
                )
            )

        super_admins = await _get_super_admins(db)
        for sa in super_admins:
            db.add(
                Notification(
                    user_id=sa.id,
                    type=NotificationType.ANNOUNCEMENT,
                    title=f"{label} Received ({_format_ngn(amount)})",
                    message=(
                        f"Client paid {label} for '{ag.title}' via Paystack (ref: {reference}). "
                        f"{status_note}"
                    ),
                    data={"agreement_id": str(ag.id), "payment_type": payment_type, "reference": reference},
                )
            )

    await db.flush()
    return ag, payment_type, True


# ─── Config & Banks ───────────────────────────────────────────────────────────

@router.get("/config")
async def get_payment_config(current_user: ActiveUser):
    return {
        "paystack_configured": paystack_service.is_configured,
        "paystack_public_key": settings.PAYSTACK_PUBLIC_KEY or "",
        "currency": "NGN",
    }


@router.get("/banks")
async def list_nigerian_banks(current_user: ActiveUser):
    return await paystack_service.list_banks()


@router.get("/resolve-account")
async def resolve_bank_account(
    current_user: ActiveUser,
    account_number: str = Query(..., min_length=10, max_length=10),
    bank_code: str = Query(..., min_length=2, max_length=30),
):
    if not account_number.isdigit():
        raise HTTPException(status_code=400, detail="Account number must be 10 digits.")
    if not paystack_service.is_configured:
        raise HTTPException(
            status_code=503,
            detail="Automatic account lookup requires PAYSTACK_SECRET_KEY. You can type your account name and save it manually.",
        )
    try:
        data = await paystack_service.resolve_account(account_number, bank_code)
        return {
            "account_number": data.get("account_number") or account_number,
            "account_name": data.get("account_name") or "",
            "bank_code": bank_code,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ─── Creative Payout Bank Account ─────────────────────────────────────────────

@router.get("/payout-account")
async def get_my_payout_account(db: DBSession, current_user: CreativeUser):
    res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == current_user.id)
    )
    cp = res.scalar_one_or_none()
    return {
        "paystack_configured": paystack_service.is_configured,
        "bank_name": cp.payout_bank_name if cp else None,
        "bank_code": cp.payout_bank_code if cp else None,
        "account_number": cp.payout_account_number if cp else None,
        "account_name": cp.payout_account_name if cp else None,
        "has_recipient_code": bool(cp and cp.paystack_recipient_code),
        "is_complete": bool(cp and cp.payout_account_number and cp.payout_bank_code and cp.payout_account_name),
    }


@router.put("/payout-account")
async def save_my_payout_account(
    payload: PayoutAccountRequest,
    db: DBSession,
    current_user: CreativeUser,
):
    acct_num = payload.account_number.strip()
    if not acct_num.isdigit() or len(acct_num) != 10:
        raise HTTPException(status_code=400, detail="Nigerian bank account number must be exactly 10 digits.")

    res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == current_user.id)
    )
    cp = res.scalar_one_or_none()
    if not cp:
        cp = CreativeProfile(user_id=current_user.id)
        db.add(cp)
        await db.flush()

    resolved_name = payload.account_name.strip()
    recipient_code = cp.paystack_recipient_code

    if paystack_service.is_configured:
        try:
            resolved = await paystack_service.resolve_account(acct_num, payload.bank_code.strip())
            if resolved.get("account_name"):
                resolved_name = str(resolved["account_name"]).strip()
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        try:
            rec = await paystack_service.create_transfer_recipient(
                name=resolved_name,
                account_number=acct_num,
                bank_code=payload.bank_code.strip(),
                currency="NGN",
            )
            recipient_code = rec.get("recipient_code") or recipient_code
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    cp.payout_bank_name = payload.bank_name.strip()
    cp.payout_bank_code = payload.bank_code.strip()
    cp.payout_account_number = acct_num
    cp.payout_account_name = resolved_name
    cp.paystack_recipient_code = recipient_code
    await db.flush()

    return {
        "message": (
            "Payout bank account verified and saved with Paystack."
            if recipient_code
            else "Payout bank account saved."
        ),
        "bank_name": cp.payout_bank_name,
        "bank_code": cp.payout_bank_code,
        "account_number": cp.payout_account_number,
        "account_name": cp.payout_account_name,
        "has_recipient_code": bool(cp.paystack_recipient_code),
        "is_complete": True,
    }


# ─── Conversation Agreement Endpoints ─────────────────────────────────────────

async def _load_conversation_parties(
    db: DBSession, conversation_id: UUID, current_user: User
) -> tuple[Conversation, User, User]:
    conv_res = await db.execute(
        select(Conversation)
        .options(selectinload(Conversation.participants).joinedload(ConversationParticipant.user))
        .where(Conversation.id == conversation_id)
    )
    conv = conv_res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    part_ids = {p.user_id for p in conv.participants}
    if current_user.id not in part_ids:
        raise HTTPException(status_code=403, detail="Not authorized to access this conversation.")

    users = [p.user for p in conv.participants if p.user]
    client_user = next((u for u in users if u.role == UserRole.CLIENT), None)
    creative_user = next((u for u in users if u.role == UserRole.CREATIVE), None)
    if not client_user or not creative_user:
        raise HTTPException(
            status_code=400,
            detail="Agreements are only available between a Client and a Creative.",
        )
    return conv, client_user, creative_user


@router.get("/conversations/{conversation_id}/agreement")
async def get_conversation_agreement(
    conversation_id: UUID, db: DBSession, current_user: ActiveUser
):
    conv, client_user, creative_user = await _load_conversation_parties(
        db, conversation_id, current_user
    )

    ag_res = await db.execute(
        select(ProjectAgreement)
        .options(
            joinedload(ProjectAgreement.client_user),
            joinedload(ProjectAgreement.creative_user),
        )
        .where(ProjectAgreement.conversation_id == conversation_id)
        .order_by(ProjectAgreement.created_at.desc())
        .limit(1)
    )
    ag = ag_res.scalar_one_or_none()

    cp_res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == creative_user.id)
    )
    cp = cp_res.scalar_one_or_none()

    clp_res = await db.execute(
        select(ClientProfile).where(ClientProfile.user_id == client_user.id)
    )
    clp = clp_res.scalar_one_or_none()

    has_payout = bool(cp and cp.payout_account_number and cp.payout_bank_code)
    return {
        "agreement": _serialize_agreement(ag, cp, clp) if ag else None,
        "paystack_configured": paystack_service.is_configured,
        "creative_has_payout_account": has_payout,
        "creative_payout_summary": (
            f"{cp.payout_bank_name} ••••{cp.payout_account_number[-4:]}"
            if has_payout and cp and cp.payout_account_number
            else None
        ),
    }


@router.post("/conversations/{conversation_id}/agree")
async def agree_on_conversation(
    conversation_id: UUID,
    payload: AgreeRequest,
    db: DBSession,
    current_user: ActiveUser,
):
    conv, client_user, creative_user = await _load_conversation_parties(
        db, conversation_id, current_user
    )

    if payload.title:
        assert_no_contact_info(payload.title, current_user.role)
    if payload.deliverables:
        assert_no_contact_info(payload.deliverables, current_user.role)

    ag_res = await db.execute(
        select(ProjectAgreement)
        .options(
            joinedload(ProjectAgreement.client_user),
            joinedload(ProjectAgreement.creative_user),
        )
        .where(ProjectAgreement.conversation_id == conversation_id)
        .order_by(ProjectAgreement.created_at.desc())
        .limit(1)
    )
    ag = ag_res.scalar_one_or_none()

    cp_res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == creative_user.id)
    )
    cp = cp_res.scalar_one_or_none()

    clp_res = await db.execute(
        select(ClientProfile).where(ClientProfile.user_id == client_user.id)
    )
    clp = clp_res.scalar_one_or_none()

    is_client = current_user.id == client_user.id
    now = datetime.now(timezone.utc)

    # Confirming an existing proposal awaiting counterparty approval
    if (
        ag
        and ag.status == "awaiting_counterparty"
        and (
            payload.confirm_existing
            or (
                payload.work_funds_amount is None
                and payload.main_pay_amount is None
                and payload.title is None
            )
        )
    ):
        if (is_client and ag.client_agreed) or (not is_client and ag.creative_agreed):
            return {
                "message": "You have already agreed. Waiting for the other party to confirm.",
                "just_mutually_agreed": False,
                "agreement": _serialize_agreement(ag, cp, clp),
            }

        if is_client:
            ag.client_agreed = True
            ag.client_agreed_at = now
        else:
            ag.creative_agreed = True
            ag.creative_agreed_at = now

        if ag.client_agreed and ag.creative_agreed:
            ag.status = "mutually_agreed"
            ag.work_funds_status = "not_required" if (ag.work_funds_amount or 0) <= 0 else "unpaid"
            ag.main_pay_status = "not_required" if (ag.main_pay_amount or 0) <= 0 else "unpaid"
            ag.super_admin_notified_at = now
            await _notify_agreement_mutually_confirmed(db, ag, client_user, creative_user, clp)
            await db.flush()
            return {
                "message": (
                    "Agreement confirmed by both parties! Super Admin notified — proceed to Paystack payment."
                    if is_client
                    else "Agreement confirmed by both parties! Super Admin notified and client has been prompted to pay via Paystack."
                ),
                "just_mutually_agreed": True,
                "agreement": _serialize_agreement(ag, cp, clp),
            }

    # Creating a new proposal or updating terms before mutual agreement
    if ag and ag.status in ("in_progress", "completed"):
        raise HTTPException(
            status_code=400,
            detail="Cannot edit terms on an agreement that already has payments in progress.",
        )

    work_funds = float(payload.work_funds_amount if payload.work_funds_amount is not None else (ag.work_funds_amount if ag else 0.0))
    main_pay = float(payload.main_pay_amount if payload.main_pay_amount is not None else (ag.main_pay_amount if ag else 0.0))
    if work_funds + main_pay <= 0:
        raise HTTPException(
            status_code=400,
            detail="Please enter an amount greater than ₦0 for Work Funds and/or Main Pay.",
        )

    title = (payload.title or (ag.title if ag else None) or conv.subject or "Zë Creative Project").strip()
    deliverables = payload.deliverables.strip() if payload.deliverables is not None else (ag.deliverables if ag else None)

    if ag and ag.status == "awaiting_counterparty":
        ag.title = title
        ag.deliverables = deliverables
        ag.work_funds_amount = work_funds
        ag.main_pay_amount = main_pay
        ag.proposed_by_user_id = current_user.id
        ag.client_agreed = is_client
        ag.client_agreed_at = now if is_client else None
        ag.creative_agreed = not is_client
        ag.creative_agreed_at = now if not is_client else None
    else:
        ag = ProjectAgreement(
            conversation_id=conversation_id,
            client_user_id=client_user.id,
            creative_user_id=creative_user.id,
            proposed_by_user_id=current_user.id,
            title=title,
            deliverables=deliverables,
            currency="NGN",
            work_funds_amount=work_funds,
            main_pay_amount=main_pay,
            client_agreed=is_client,
            client_agreed_at=now if is_client else None,
            creative_agreed=not is_client,
            creative_agreed_at=now if not is_client else None,
            status="awaiting_counterparty",
            work_funds_status="not_required" if work_funds <= 0 else "unpaid",
            main_pay_status="not_required" if main_pay <= 0 else "unpaid",
        )
        db.add(ag)
        await db.flush()
        ag.client_user = client_user
        ag.creative_user = creative_user

    proposer_name = f"{current_user.first_name} {current_user.last_name}".strip() or current_user.email
    other_user = creative_user if is_client else client_user

    db.add(
        Message(
            conversation_id=conversation_id,
            sender_id=current_user.id,
            content=(
                f"Agreement Proposed — '{title}'\n"
                f"Work Funds: {_format_ngn(work_funds)} | Main Pay: {_format_ngn(main_pay)}.\n"
                f"Waiting for {other_user.first_name} to press 'Agreed' to notify Super Admin."
            ),
        )
    )
    conv.last_message_at = now
    db.add(
        Notification(
            user_id=other_user.id,
            type=NotificationType.NEW_MESSAGE,
            title=f"Agreement Ready to Confirm: {title}",
            message=f"{proposer_name} proposed terms (Work Funds: {_format_ngn(work_funds)}, Main Pay: {_format_ngn(main_pay)}). Open chat to press Agreed.",
            data={"conversation_id": str(conversation_id), "agreement_id": str(ag.id)},
        )
    )
    await db.flush()

    return {
        "message": f"Terms saved! Waiting for {other_user.first_name} to press Agreed.",
        "just_mutually_agreed": False,
        "agreement": _serialize_agreement(ag, cp, clp),
    }


# ─── Paystack Checkout & Verification ─────────────────────────────────────────

@router.post("/agreements/{agreement_id}/initialize")
async def initialize_agreement_payment(
    agreement_id: UUID,
    payload: InitializePaymentRequest,
    db: DBSession,
    current_user: ClientUser,
):
    ag_res = await db.execute(
        select(ProjectAgreement)
        .options(
            joinedload(ProjectAgreement.client_user),
            joinedload(ProjectAgreement.creative_user),
        )
        .where(ProjectAgreement.id == agreement_id)
    )
    ag = ag_res.scalar_one_or_none()
    if not ag:
        raise HTTPException(status_code=404, detail="Agreement not found.")
    if ag.client_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the hiring client can pay this agreement.")
    if ag.status not in ("mutually_agreed", "in_progress"):
        raise HTTPException(
            status_code=400,
            detail="Both client and creative must press Agreed before initiating payment.",
        )

    payment_type = payload.payment_type
    wf_amt = float(ag.work_funds_amount or 0.0)
    mp_amt = float(ag.main_pay_amount or 0.0)

    if payment_type == "work_funds":
        amount = wf_amt
        stream_status = ag.work_funds_status
        label = "Work Funds"
        prefix = "ZE-WF"
        if amount <= 0:
            raise HTTPException(status_code=400, detail="Work Funds is not required for this agreement.")
        if stream_status in ("paid", "disbursed"):
            raise HTTPException(status_code=400, detail="Work Funds has already been paid.")
    elif payment_type == "main_pay":
        amount = mp_amt
        stream_status = ag.main_pay_status
        label = "Main Pay"
        prefix = "ZE-MP"
        if amount <= 0:
            raise HTTPException(status_code=400, detail="Main Pay is not required for this agreement.")
        if stream_status in ("paid", "disbursed"):
            raise HTTPException(status_code=400, detail="Main Pay has already been paid.")
    else:
        if wf_amt <= 0 or mp_amt <= 0:
            raise HTTPException(
                status_code=400,
                detail="Combined checkout requires both Work Funds and Main Pay amounts above ₦0.",
            )
        if ag.work_funds_status != "unpaid" or ag.main_pay_status != "unpaid":
            raise HTTPException(
                status_code=400,
                detail="One or both payment streams have already been paid.",
            )
        amount = wf_amt + mp_amt
        label = "Work Funds + Main Pay"
        prefix = "ZE-ALL"

    if not paystack_service.is_configured:
        raise HTTPException(
            status_code=503,
            detail="Paystack is not configured yet. Please ask the administrator to add PAYSTACK_SECRET_KEY.",
        )

    ref = f"{prefix}-{secrets.token_hex(8).upper()}"
    callback_url = (
        f"{settings.frontend_url}/client?tab=messages&conversation={ag.conversation_id}&paystack_ref={ref}"
    )

    try:
        data = await paystack_service.initialize_transaction(
            email=current_user.email,
            amount_ngn=amount,
            reference=ref,
            callback_url=callback_url,
            metadata={
                "agreement_id": str(ag.id),
                "conversation_id": str(ag.conversation_id),
                "payment_type": payment_type,
                "label": label,
                "work_funds_amount": wf_amt,
                "main_pay_amount": mp_amt,
                "project_title": ag.title,
                "client_user_id": str(ag.client_user_id),
                "creative_user_id": str(ag.creative_user_id),
            },
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    db.add(
        Payment(
            user_id=current_user.id,
            amount=amount,
            currency="NGN",
            status=PaymentStatus.PENDING,
            payment_provider="paystack",
            external_payment_id=ref,
            description=f"{label} for '{ag.title}'",
            meta_data={
                "agreement_id": str(ag.id),
                "conversation_id": str(ag.conversation_id),
                "payment_type": payment_type,
                "work_funds_amount": wf_amt,
                "main_pay_amount": mp_amt,
                "creative_user_id": str(ag.creative_user_id),
            },
        )
    )

    if payment_type == "work_funds":
        ag.work_funds_paystack_ref = ref
    elif payment_type == "main_pay":
        ag.main_pay_paystack_ref = ref
    else:
        ag.work_funds_paystack_ref = ref
        ag.main_pay_paystack_ref = ref
    await db.flush()

    return {
        "authorization_url": data.get("authorization_url"),
        "access_code": data.get("access_code"),
        "reference": ref,
        "amount": amount,
        "payment_type": payment_type,
    }


@router.post("/verify/{reference}")
async def verify_payment(reference: str, db: DBSession, current_user: ActiveUser):
    if not paystack_service.is_configured:
        raise HTTPException(status_code=503, detail="Paystack is not configured on the server.")

    try:
        tx = await paystack_service.verify_transaction(reference)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if tx.get("status") != "success":
        raise HTTPException(
            status_code=400,
            detail=f"Payment has not completed yet (status: {tx.get('status')}).",
        )

    verified_kobo = int(tx.get("amount") or 0)
    ag, payment_type, _ = await _mark_payment_paid_idempotent(
        db, reference, verified_amount_kobo=verified_kobo
    )
    if not ag:
        raise HTTPException(status_code=404, detail="Matching payment record not found.")

    if current_user.role not in (UserRole.ADMIN, UserRole.SUPER_ADMIN) and current_user.id not in (
        ag.client_user_id,
        ag.creative_user_id,
    ):
        raise HTTPException(status_code=403, detail="Not authorized to view this payment.")

    cp_res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == ag.creative_user_id)
    )
    clp_res = await db.execute(
        select(ClientProfile).where(ClientProfile.user_id == ag.client_user_id)
    )
    verified_label = (
        "Work Funds & Main Pay"
        if payment_type == "both"
        else "Work Funds"
        if payment_type == "work_funds"
        else "Main Pay"
    )
    return {
        "message": f"{verified_label} verified successfully!",
        "payment_type": payment_type,
        "agreement": _serialize_agreement(ag, cp_res.scalar_one_or_none(), clp_res.scalar_one_or_none()),
    }


@router.post("/paystack/webhook")
async def paystack_webhook(request: Request, db: DBSession):
    raw_body = await request.body()
    signature = request.headers.get("x-paystack-signature")
    if not paystack_service.verify_webhook_signature(raw_body, signature):
        raise HTTPException(status_code=401, detail="Invalid Paystack webhook signature.")

    try:
        event_body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.")

    event = event_body.get("event")
    data = event_body.get("data") or {}
    ref = data.get("reference")

    if event == "charge.success" and ref:
        verified_kobo = int(data.get("amount") or 0)
        try:
            await _mark_payment_paid_idempotent(db, str(ref), verified_amount_kobo=verified_kobo)
        except Exception as exc:
            logger.warning(f"[PAYSTACK WEBHOOK] charge.success error for {ref}: {exc}")

    elif event == "transfer.success" and ref:
        t_code = data.get("transfer_code") or ref
        now = datetime.now(timezone.utc)
        res_wf = await db.execute(
            select(ProjectAgreement).where(ProjectAgreement.work_funds_transfer_code == t_code)
        )
        ag_wf = res_wf.scalar_one_or_none()
        if ag_wf and ag_wf.work_funds_status != "disbursed":
            ag_wf.work_funds_status = "disbursed"
            ag_wf.work_funds_disbursed_at = now
        res_mp = await db.execute(
            select(ProjectAgreement).where(ProjectAgreement.main_pay_transfer_code == t_code)
        )
        ag_mp = res_mp.scalar_one_or_none()
        if ag_mp and ag_mp.main_pay_status != "disbursed":
            ag_mp.main_pay_status = "disbursed"
            ag_mp.main_pay_disbursed_at = now
        await db.flush()

    return {"received": True}


# ─── Admin Agreements & Disbursement Endpoints ────────────────────────────────

@router.get("/admin/agreements")
async def admin_list_agreements(db: DBSession, admin: AdminUser):
    res = await db.execute(
        select(ProjectAgreement)
        .options(
            joinedload(ProjectAgreement.client_user),
            joinedload(ProjectAgreement.creative_user),
        )
        .order_by(ProjectAgreement.created_at.desc())
    )
    agreements = list(res.unique().scalars().all())

    cr_ids = {a.creative_user_id for a in agreements}
    cl_ids = {a.client_user_id for a in agreements}

    cp_map: dict[UUID, CreativeProfile] = {}
    if cr_ids:
        cp_res = await db.execute(
            select(CreativeProfile).where(CreativeProfile.user_id.in_(cr_ids))
        )
        for cp in cp_res.scalars().all():
            cp_map[cp.user_id] = cp

    clp_map: dict[UUID, ClientProfile] = {}
    if cl_ids:
        clp_res = await db.execute(
            select(ClientProfile).where(ClientProfile.user_id.in_(cl_ids))
        )
        for clp in clp_res.scalars().all():
            clp_map[clp.user_id] = clp

    items = [
        _serialize_agreement(a, cp_map.get(a.creative_user_id), clp_map.get(a.client_user_id))
        for a in agreements
    ]

    summary = {
        "total": len(agreements),
        "mutually_agreed": sum(1 for a in agreements if a.status in ("mutually_agreed", "in_progress", "completed")),
        "pending_disbursement": sum(
            1
            for a in agreements
            if a.work_funds_status == "paid" or a.main_pay_status == "paid"
        ),
        "work_funds_volume": float(sum(a.work_funds_amount or 0.0 for a in agreements if a.status != "awaiting_counterparty")),
        "main_pay_volume": float(sum(a.main_pay_amount or 0.0 for a in agreements if a.status != "awaiting_counterparty")),
    }

    return {
        "paystack_configured": paystack_service.is_configured,
        "auto_disburse_work_funds": bool(settings.PAYSTACK_AUTO_DISBURSE_WORK_FUNDS),
        "summary": summary,
        "items": items,
    }


@router.post("/admin/agreements/{agreement_id}/disburse")
async def admin_disburse_agreement_payment(
    agreement_id: UUID,
    payload: DisbursePaymentRequest,
    db: DBSession,
    admin: AdminUser,
):
    ag_res = await db.execute(
        select(ProjectAgreement)
        .options(
            joinedload(ProjectAgreement.client_user),
            joinedload(ProjectAgreement.creative_user),
        )
        .where(ProjectAgreement.id == agreement_id)
    )
    ag = ag_res.scalar_one_or_none()
    if not ag:
        raise HTTPException(status_code=404, detail="Agreement not found.")

    payment_type = payload.payment_type
    is_wf = payment_type == "work_funds"
    label = "Work Funds" if is_wf else "Main Pay"
    current_status = ag.work_funds_status if is_wf else ag.main_pay_status
    amount = float((ag.work_funds_amount if is_wf else ag.main_pay_amount) or 0.0)

    if current_status != "paid":
        raise HTTPException(
            status_code=400,
            detail=f"{label} must be paid by the client before disbursement (current status: {current_status}).",
        )

    cp_res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == ag.creative_user_id)
    )
    cp = cp_res.scalar_one_or_none()
    clp_res = await db.execute(
        select(ClientProfile).where(ClientProfile.user_id == ag.client_user_id)
    )
    clp = clp_res.scalar_one_or_none()

    transfer_code = None
    now = datetime.now(timezone.utc)

    if payload.mode == "paystack":
        if not paystack_service.is_configured:
            raise HTTPException(
                status_code=503,
                detail="Paystack is not configured yet. Add PAYSTACK_SECRET_KEY or mark as manually disbursed.",
            )
        if not cp or not cp.payout_account_number or not cp.payout_bank_code:
            raise HTTPException(
                status_code=400,
                detail="The creative has not saved a payout bank account yet.",
            )
        if not cp.paystack_recipient_code:
            try:
                rec = await paystack_service.create_transfer_recipient(
                    name=cp.payout_account_name or f"{ag.creative_user.first_name} {ag.creative_user.last_name}",
                    account_number=cp.payout_account_number,
                    bank_code=cp.payout_bank_code,
                    currency="NGN",
                )
                cp.paystack_recipient_code = rec.get("recipient_code")
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc))

        t_ref = f"ZE-TRF-{'WF' if is_wf else 'MP'}-{secrets.token_hex(6).upper()}"
        try:
            t_data = await paystack_service.initiate_transfer(
                amount_ngn=amount,
                recipient_code=cp.paystack_recipient_code,
                reason=f"{label}: {ag.title}",
                reference=t_ref,
            )
            transfer_code = t_data.get("transfer_code") or t_ref
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
    else:
        transfer_code = f"MANUAL-{'WF' if is_wf else 'MP'}-{secrets.token_hex(4).upper()}"

    if is_wf:
        ag.work_funds_status = "disbursed"
        ag.work_funds_transfer_code = transfer_code
        ag.work_funds_disbursed_at = now
    else:
        ag.main_pay_status = "disbursed"
        ag.main_pay_transfer_code = transfer_code
        ag.main_pay_disbursed_at = now

    if payload.notes:
        existing_notes = (ag.admin_notes or "").strip()
        ag.admin_notes = f"{existing_notes}\n[{label} {payload.mode}] {payload.notes.strip()}".strip()

    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action=AuditAction.PAYMENT_PROCESSED,
            target_user_id=ag.creative_user_id,
            target_resource_type="project_agreement",
            target_resource_id=str(ag.id),
            description=f"Disbursed {label} ({_format_ngn(amount)}) via {payload.mode} for '{ag.title}' (ref: {transfer_code}).",
        )
    )
    db.add(
        Notification(
            user_id=ag.creative_user_id,
            type=NotificationType.NEW_MESSAGE,
            title=f"{label} Disbursed: {ag.title}",
            message=f"{_format_ngn(amount)} ({label}) has been sent to your bank account.",
            data={"agreement_id": str(ag.id), "payment_type": payment_type, "transfer_code": transfer_code},
        )
    )
    await db.flush()

    return {
        "message": f"{label} ({_format_ngn(amount)}) marked disbursed via {payload.mode}.",
        "transfer_code": transfer_code,
        "agreement": _serialize_agreement(ag, cp, clp),
    }


@router.patch("/admin/agreements/{agreement_id}/complete")
async def admin_complete_agreement(
    agreement_id: UUID, db: DBSession, admin: AdminUser
):
    ag_res = await db.execute(
        select(ProjectAgreement)
        .options(
            joinedload(ProjectAgreement.client_user),
            joinedload(ProjectAgreement.creative_user),
        )
        .where(ProjectAgreement.id == agreement_id)
    )
    ag = ag_res.scalar_one_or_none()
    if not ag:
        raise HTTPException(status_code=404, detail="Agreement not found.")

    ag.status = "completed"
    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action=AuditAction.PAYMENT_PROCESSED,
            target_user_id=ag.creative_user_id,
            target_resource_type="project_agreement",
            target_resource_id=str(ag.id),
            description=f"Marked project agreement '{ag.title}' as completed.",
        )
    )
    await db.flush()

    cp_res = await db.execute(
        select(CreativeProfile).where(CreativeProfile.user_id == ag.creative_user_id)
    )
    clp_res = await db.execute(
        select(ClientProfile).where(ClientProfile.user_id == ag.client_user_id)
    )
    return {
        "message": f"Agreement '{ag.title}' marked completed.",
        "agreement": _serialize_agreement(ag, cp_res.scalar_one_or_none(), clp_res.scalar_one_or_none()),
    }
