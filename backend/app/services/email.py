"""
Transactional email service supporting Brevo HTTPS API (primary) and SMTP fallback.
"""
from html import escape
import logging
from typing import Optional
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import httpx

try:
    import aiosmtplib
except ImportError:
    aiosmtplib = None

from app.core.config import settings

logger = logging.getLogger(__name__)

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


class EmailService:
    @property
    def provider(self) -> str:
        if settings.BREVO_API_KEY:
            return "brevo"
        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            return "smtp"
        return "disabled"

    @property
    def enabled(self) -> bool:
        return self.provider != "disabled"

    def _layout(self, heading: str, subheading: str, content_html: str) -> str:
        return f"""
        <div style="background:#F4F0FF;padding:28px 16px;font-family:'Plus Jakarta Sans','Inter',Arial,sans-serif;color:#171526;">
          <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #EAE1FF;box-shadow:0 12px 36px rgba(100,75,160,0.10);">
            <div style="background:linear-gradient(135deg,#171526 0%,#7952F5 65%,#9B55FF 100%);padding:34px 28px;text-align:center;">
              <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#EAE1FF;font-weight:700;">Zë | Creatives Studio</p>
              <h1 style="margin:0;color:#FFFFFF;font-size:24px;line-height:1.3;font-weight:800;">{heading}</h1>
              {f'<p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:13px;">{subheading}</p>' if subheading else ''}
            </div>
            <div style="padding:32px 28px;font-size:15px;line-height:1.65;color:#171526;">
              {content_html}
              <hr style="border:none;border-top:1px solid #EAE1FF;margin:28px 0 18px;" />
              <p style="margin:0;font-size:12px;color:#77738D;">
                Zë | Creatives Studio • Where Exceptional Creatives Meet Extraordinary Opportunities.
              </p>
            </div>
          </div>
        </div>
        """

    async def _send(self, to_email: str, subject: str, html_content: str) -> bool:
        active_provider = self.provider

        if active_provider == "brevo":
            headers = {
                "api-key": settings.BREVO_API_KEY,
                "accept": "application/json",
                "content-type": "application/json",
            }
            payload = {
                "sender": {
                    "name": settings.EMAIL_FROM_NAME or "Zë | Creatives Studio",
                    "email": settings.EMAIL_FROM,
                },
                "to": [{"email": to_email}],
                "subject": subject,
                "htmlContent": html_content,
            }
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    resp = await client.post(BREVO_API_URL, json=payload, headers=headers)
                if 200 <= resp.status_code < 300:
                    msg_id = resp.json().get("messageId") if resp.content else None
                    logger.info(f"[BREVO] Sent '{subject}' to {to_email} (messageId={msg_id})")
                    return True
                logger.error(
                    f"[BREVO] Failed ({resp.status_code}) sending '{subject}' to {to_email}: {resp.text}"
                )
                return False
            except Exception as exc:
                logger.error(f"[BREVO] Error sending '{subject}' to {to_email}: {exc}")
                return False

        if active_provider == "smtp" and aiosmtplib is not None:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>"
            msg["To"] = to_email
            msg.attach(MIMEText(html_content, "html"))
            use_implicit_tls = settings.SMTP_PORT == 465
            use_start_tls = (not use_implicit_tls) and settings.SMTP_TLS
            try:
                await aiosmtplib.send(
                    msg,
                    hostname=settings.SMTP_HOST,
                    port=settings.SMTP_PORT,
                    username=settings.SMTP_USER,
                    password=settings.SMTP_PASSWORD,
                    use_tls=use_implicit_tls,
                    start_tls=use_start_tls,
                )
                logger.info(f"[SMTP] Sent '{subject}' to {to_email}")
                return True
            except Exception as exc:
                logger.error(f"[SMTP] Failed sending '{subject}' to {to_email}: {exc}")
                return False

        logger.warning(
            f"[EMAIL DISABLED] No BREVO_API_KEY or SMTP credentials configured. "
            f"Skipped '{subject}' -> {to_email}"
        )
        return False

    async def send_application_received(
        self, to_email: str, first_name: str, role: str = "creative"
    ) -> bool:
        safe_name = escape(first_name or "there")
        role_label = "creative professional" if role == "creative" else "client & employer partner"
        workspace_label = "Creative Studio" if role == "creative" else "Client Hiring Workspace"
        explore_url = f"{settings.frontend_url}/jobs"
        subject = "We received your Zë | Creatives Studio application — Vetting in Progress"
        content = f"""
        <p style="margin-top:0;">Hi <strong>{safe_name}</strong>,</p>
        <p>Thank you for registering to join <strong>Zë | Creatives Studio</strong> as a {role_label}.</p>
        <div style="background:#FCFAFF;border:1px solid #EAE1FF;border-radius:14px;padding:16px 18px;margin:18px 0;">
          <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#7952F5;">Status: Pending Vetting Review</p>
          <p style="margin:0;font-size:14px;color:#171526;">
            We have received your registration details, portfolio/project history, and identification documents. Our Super Admin team is reviewing your application and will email you back with your vetting result.
          </p>
        </div>
        <p>Once approved, your <strong>{workspace_label}</strong> and official Zë identity will be created for you immediately.</p>
        <div style="text-align:center;margin:26px 0 10px;">
          <a href="{explore_url}" style="display:inline-block;background:#171526;color:#FFFFFF;padding:13px 26px;border-radius:999px;text-decoration:none;font-weight:700;font-size:14px;">
            Explore Opportunities While You Wait &rarr;
          </a>
        </div>
        """
        html = self._layout(
            "Application Received for Vetting",
            "Thank you for submitting your details to Zë | Creatives Studio",
            content,
        )
        return await self._send(to_email, subject, html)

    async def send_invitation(
        self,
        to_email: str,
        first_name: str,
        raw_token: str,
        role: str,
        username: Optional[str] = None,
        member_id: Optional[str] = None,
        has_password: bool = False,
    ) -> bool:
        safe_name = escape(first_name or "there")
        activation_url = f"{settings.frontend_url}/activate?token={raw_token}"
        sign_in_url = f"{settings.frontend_url}/sign-in"
        role_label = "Creative Studio" if role == "creative" else "Client Hiring Workspace"

        identity_lines = []
        if username:
            identity_lines.append(
                f'<p style="margin:4px 0;font-size:14px;"><strong>Username:</strong> @{escape(username)}</p>'
            )
        if member_id:
            identity_lines.append(
                f'<p style="margin:4px 0;font-size:14px;"><strong>Unique Member ID:</strong> <code style="color:#7952F5;font-weight:700;">{escape(member_id)}</code></p>'
            )
        if role == "creative" and member_id:
            verify_url = f"{settings.frontend_url}/verify/{escape(member_id)}"
            identity_lines.append(
                f'<p style="margin:8px 0 0;font-size:13px;"><strong>Verified QR Pass:</strong> <a href="{verify_url}" style="color:#7952F5;font-weight:700;">View &amp; Download QR Pass &rarr;</a></p>'
            )

        identity_block = ""
        if identity_lines:
            identity_block = f"""
            <div style="background:#FCFAFF;border:1px solid #EAE1FF;border-radius:14px;padding:16px 18px;margin:18px 0;">
              <p style="margin:0 0 8px;font-size:12px;color:#7952F5;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Your Official Zë | Creatives Studio Identity</p>
              {''.join(identity_lines)}
            </div>
            """

        if has_password:
            subject = "Vetting Approved! Welcome to Zë | Creatives Studio — Your Workspace Is Ready"
            action_block = f"""
            <p>You can sign in immediately using the email &amp; password you created during registration, or click <strong>Continue with Google</strong> on the sign-in page.</p>
            <div style="text-align:center;margin:28px 0;">
              <a href="{sign_in_url}" style="display:inline-block;background:#171526;color:#FFFFFF;padding:14px 30px;border-radius:999px;text-decoration:none;font-weight:700;font-size:15px;">
                Sign In to Your Workspace &rarr;
              </a>
            </div>
            <p style="color:#77738D;font-size:13px;word-break:break-all;">
              Sign-in URL: <a href="{sign_in_url}" style="color:#7952F5;">{sign_in_url}</a>
            </p>
            """
        else:
            subject = "Vetting Approved! Welcome to Zë | Creatives Studio — Activate Your Workspace"
            action_block = f"""
            <p>Sign in directly with <strong>Continue with Google</strong> on the sign-in page, OR click the button below to set a separate password and activate your account (link expires in 72 hours).</p>
            <div style="text-align:center;margin:28px 0;">
              <a href="{activation_url}" style="display:inline-block;background:#7952F5;color:#FFFFFF;padding:14px 30px;border-radius:999px;text-decoration:none;font-weight:700;font-size:15px;">
                Activate My Account
              </a>
            </div>
            <p style="color:#77738D;font-size:13px;word-break:break-all;">
              Or paste this activation link into your browser:<br />
              <a href="{activation_url}" style="color:#7952F5;">{activation_url}</a>
            </p>
            """

        content = f"""
        <div style="display:inline-block;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin-bottom:14px;">
          Vetting Result: Approved
        </div>
        <h2 style="margin:0 0 12px;font-size:20px;">Congratulations, {safe_name}!</h2>
        <p style="margin:0 0 14px;">
          Your <strong>{escape(role)}</strong> application has passed our Super Admin vetting review, and your <strong>{role_label}</strong> has now been created.
        </p>
        {identity_block}
        {action_block}
        """
        html = self._layout(
            "Welcome to Zë | Creatives Studio",
            f"Your {role_label} is ready",
            content,
        )
        return await self._send(to_email, subject, html)

    async def send_password_reset(self, to_email: str, first_name: str, raw_token: str) -> bool:
        safe_name = escape(first_name or "there")
        reset_url = f"{settings.frontend_url}/reset-password?token={raw_token}"
        subject = "Reset your Zë | Creatives Studio password"
        content = f"""
        <p style="margin-top:0;">Hi <strong>{safe_name}</strong>,</p>
        <p>We received a request to reset your Zë | Creatives Studio password.</p>
        <div style="text-align:center;margin:28px 0;">
          <a href="{reset_url}" style="display:inline-block;background:#7952F5;color:#FFFFFF;padding:14px 30px;border-radius:999px;text-decoration:none;font-weight:700;font-size:15px;">
            Reset Password
          </a>
        </div>
        <p style="color:#77738D;font-size:13px;">This link expires in 24 hours. If you didn&apos;t request this, you can safely ignore this email.</p>
        """
        html = self._layout("Password Reset", "Secure account recovery", content)
        return await self._send(to_email, subject, html)

    async def send_application_status(
        self,
        to_email: str,
        first_name: str,
        status: str,
        reason: Optional[str] = None,
        role: str = "creative",
    ) -> bool:
        safe_name = escape(first_name or "there")
        safe_reason = escape(reason) if reason else None
        workspace_label = "Creative Studio" if role == "creative" else "Client Hiring Workspace"
        reapply_url = f"{settings.frontend_url}/apply/{'creative' if role == 'creative' else 'client'}"

        if status == "approved":
            subject = "Vetting Approved! Your Zë | Creatives Studio application succeeded"
            heading = "Vetting Result: Approved"
            body = f"""
            <div style="display:inline-block;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin-bottom:14px;">
              Vetting Result: Approved
            </div>
            <p style="margin-top:0;">Hi <strong>{safe_name}</strong>,</p>
            <p>Great news! Your {escape(role)} application has passed our vetting review and your <strong>{workspace_label}</strong> has now been created for you.</p>
            <p>Please check your activation email or sign in directly with Google on Zë | Creatives Studio.</p>
            """
        elif status == "more_info_requested":
            subject = "Vetting Update: Additional Information Needed — Zë | Creatives Studio"
            heading = "Additional Details Requested"
            notes_block = (
                f'<div style="background:#FCFAFF;border:1px solid #EAE1FF;border-radius:14px;padding:14px 18px;margin:16px 0;"><p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#7952F5;">Reviewer Note</p><p style="margin:0;font-size:14px;">{safe_reason}</p></div>'
                if safe_reason
                else ""
            )
            body = f"""
            <div style="display:inline-block;background:#FEF3C7;border:1px solid #FDE68A;color:#92400E;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin-bottom:14px;">
              Vetting Status: More Info Requested
            </div>
            <p style="margin-top:0;">Hi <strong>{safe_name}</strong>,</p>
            <p>Our Super Admin vetting team reviewed your {escape(role)} submission and needs a bit more information before making a final decision.</p>
            {notes_block}
            <p>Reply to this email or submit updated details at <a href="{reapply_url}" style="color:#7952F5;font-weight:600;">Zë | Creatives Studio</a>.</p>
            """
        else:
            subject = "Vetting Result: Update on your Zë | Creatives Studio application"
            heading = "Vetting Result Update"
            reason_block = (
                f'<div style="background:#FFF1F2;border:1px solid #FECDD3;border-radius:14px;padding:14px 18px;margin:16px 0;"><p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#BE123C;">Vetting Feedback</p><p style="margin:0;font-size:14px;color:#171526;">{safe_reason}</p></div>'
                if safe_reason
                else ""
            )
            body = f"""
            <div style="display:inline-block;background:#FFF1F2;border:1px solid #FECDD3;color:#9F1239;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin-bottom:14px;">
              Vetting Result: Not Approved
            </div>
            <p style="margin-top:0;">Hi <strong>{safe_name}</strong>,</p>
            <p>Thank you for applying to join Zë | Creatives Studio. After careful vetting of your portfolio, project history, and verification details, we are unable to approve your application at this time.</p>
            {reason_block}
            <p>You&apos;re always welcome to update your portfolio or credentials and <a href="{reapply_url}" style="color:#7952F5;font-weight:600;">re-apply in the future</a>.</p>
            """

        html = self._layout(heading, "Zë | Creatives Studio Vetting Team", body)
        return await self._send(to_email, subject, html)

    async def send_agreement_super_admin_notification(
        self,
        to_email: str,
        project_title: str,
        deliverables: Optional[str],
        client_name: str,
        client_org: Optional[str],
        client_email: str,
        creative_name: str,
        creative_email: str,
        creative_member_id: Optional[str],
        work_funds_amount: float,
        main_pay_amount: float,
        currency: str = "NGN",
    ) -> bool:
        symbol = "₦" if currency.upper() == "NGN" else f"{currency.upper()} "
        safe_title = escape(project_title or "Project Agreement")
        safe_deliverables = escape(deliverables or "Agreed directly in chat thread.")
        safe_client = escape(client_name)
        safe_org = escape(client_org or "")
        safe_client_email = escape(client_email)
        safe_creative = escape(creative_name)
        safe_creative_email = escape(creative_email)
        safe_member_id = escape(creative_member_id or "—")
        total = (work_funds_amount or 0.0) + (main_pay_amount or 0.0)
        admin_url = f"{settings.frontend_url}/admin"

        subject = f"New Mutual Agreement: {project_title} — {client_name} & {creative_name}"
        content = f"""
        <div style="display:inline-block;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin-bottom:14px;">
          Mutual Agreement Confirmed
        </div>
        <p style="margin-top:0;">A client and creative on <strong>Zë | Creatives Studio</strong> have both clicked <strong>Agreed</strong> on their project terms and are ready for two-stream Paystack payments.</p>

        <div style="background:#FCFAFF;border:1px solid #EAE1FF;border-radius:16px;padding:18px;margin:18px 0;">
          <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#7952F5;">Project Terms</p>
          <p style="margin:0 0 8px;font-size:16px;font-weight:800;color:#171526;">{safe_title}</p>
          <p style="margin:0;font-size:13px;color:#77738D;">{safe_deliverables}</p>
        </div>

        <table style="width:100%;border-collapse:separate;border-spacing:10px 0;margin:16px -10px;">
          <tr>
            <td style="width:50%;background:#F4F0FF;border:1px solid #EAE1FF;border-radius:14px;padding:14px;vertical-align:top;">
              <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#7952F5;text-transform:uppercase;">Work Funds (Direct)</p>
              <p style="margin:0;font-size:18px;font-weight:800;color:#171526;">{symbol}{work_funds_amount:,.0f}</p>
              <p style="margin:4px 0 0;font-size:11px;color:#77738D;">Project funding for creative account</p>
            </td>
            <td style="width:50%;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:14px;padding:14px;vertical-align:top;">
              <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#047857;text-transform:uppercase;">Main Pay (Service Fee)</p>
              <p style="margin:0;font-size:18px;font-weight:800;color:#171526;">{symbol}{main_pay_amount:,.0f}</p>
              <p style="margin:4px 0 0;font-size:11px;color:#77738D;">Creative compensation (separate)</p>
            </td>
          </tr>
        </table>
        <p style="text-align:right;font-size:13px;font-weight:700;color:#171526;margin:6px 0 18px;">Combined Total: {symbol}{total:,.0f}</p>

        <div style="background:#FFFFFF;border:1px solid #EAE1FF;border-radius:14px;padding:16px;margin:16px 0;font-size:13px;">
          <p style="margin:0 0 6px;"><strong>Client:</strong> {safe_client}{f' ({safe_org})' if safe_org else ''} — {safe_client_email}</p>
          <p style="margin:0;"><strong>Creative:</strong> {safe_creative} (ID: {safe_member_id}) — {safe_creative_email}</p>
        </div>

        <p style="text-align:center;margin:24px 0 4px;">
          <a href="{admin_url}" style="display:inline-block;background:linear-gradient(135deg,#7952F5,#9B55FF);color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 26px;border-radius:999px;">Open Agreements &amp; Payments Console</a>
        </p>
        """
        html = self._layout("New Project Agreement", "Super Admin Payment Alert", content)
        return await self._send(to_email, subject, html)

    async def send_test_email(self, to_email: str) -> bool:
        subject = "Zë | Creatives Studio — Email Delivery Test"
        content = f"""
        <p style="margin-top:0;">Hello from <strong>Zë | Creatives Studio</strong>,</p>
        <p>Your transactional email service is configured and working via <strong>{escape(self.provider.upper())}</strong>.</p>
        <p style="font-size:13px;color:#77738D;">Sender: {escape(settings.EMAIL_FROM_NAME)} &lt;{escape(settings.EMAIL_FROM)}&gt;</p>
        """
        html = self._layout("Email Delivery Verified", "Brevo / SMTP connection test", content)
        return await self._send(to_email, subject, html)


email_service = EmailService()
