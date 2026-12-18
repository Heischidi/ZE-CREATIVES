"""
Server-side contact information blocker for marketplace messaging.
Prevents sharing phone numbers, email addresses, and off-platform messaging links
while avoiding false positives on currency/salary figures and ISO dates.
"""
import re
from typing import Optional
from fastapi import HTTPException, status

from app.core.enums import UserRole

EMAIL_STANDARD_RE = re.compile(
    r"[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}",
    re.IGNORECASE,
)
EMAIL_OBFUSCATED_RE = re.compile(
    r"\b[a-z0-9._%+\-]+\s*(?:@|\[at\]|\(at\)|\bat\b)\s*[a-z0-9.\-]+\s*"
    r"(?:\.|\[dot\]|\(dot\)|\bdot\b)\s*(?:com|net|org|ng|co|io|uk|edu|gov|info|biz|me)\b",
    re.IGNORECASE,
)
EMAIL_PROVIDER_RE = re.compile(
    r"\b(?:gmail|yahoo|outlook|hotmail|icloud|protonmail)\s*(?:\.|dot)\s*com\b",
    re.IGNORECASE,
)

OFF_PLATFORM_LINK_RE = re.compile(
    r"(?:https?://)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me)/[^\s]*",
    re.IGNORECASE,
)
OFF_PLATFORM_PROMPT_RE = re.compile(
    r"\b(?:whatsapp|telegram|instagram|ig|snapchat)\b.{0,24}(?:@[a-z0-9_.]{2,}|\+?\d[\d\s\-().]{6,})",
    re.IGNORECASE,
)

# Scrub legitimate currency amounts, comma-grouped numbers, and ISO dates before phone detection
CURRENCY_AMOUNT_RE = re.compile(
    r"(?:₦|\$|£|€|\bNGN\b|\bUSD\b|\bGBP\b|\bEUR\b|\bN)\s*\d[\d,]*(?:\.\d+)?",
    re.IGNORECASE,
)
COMMA_NUMBER_RE = re.compile(r"\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b")
ISO_DATE_RE = re.compile(r"\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b")

# Check salary amounts immediately followed by currency word (e.g. "120000 naira")
TRAILING_CURRENCY_AMOUNT_RE = re.compile(
    r"\b\d[\d,]*(?:\.\d+)?\s*(?:naira|ngn|usd|dollars?|pounds?|gbp|euros?|eur|k)\b",
    re.IGNORECASE,
)

NG_PHONE_RE = re.compile(
    r"(?:(?:\+|00)?234[\s.\-()]*(?:\(0\)[\s.\-]*)?|0)(?:70|80|81|90|91)\d[\s.\-()]*\d{3,4}[\s.\-()]*\d{3,4}\b"
)
INTL_PHONE_RE = re.compile(
    r"(?:\+|00)\d{1,3}[\s.\-()]*(?:\(\d+\)[\s.\-()]*)?(?:\d[\s.\-()]*){7,13}\b"
)
GROUPED_PHONE_RE = re.compile(r"\b\d{3,4}[\s.\-]+\d{3,4}[\s.\-]+\d{3,4}\b")
RAW_LONG_DIGITS_RE = re.compile(r"\b\d{10,15}\b")
WORD_PHONE_RE = re.compile(
    r"\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)"
    r"(?:[\s,\-]+(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)){6,}\b",
    re.IGNORECASE,
)


def detect_prohibited_contact_info(text: Optional[str]) -> Optional[str]:
    """Return a user-facing violation message if text contains contact info, else None."""
    if not text or not text.strip():
        return None

    content = text.strip()

    if (
        EMAIL_STANDARD_RE.search(content)
        or EMAIL_OBFUSCATED_RE.search(content)
        or EMAIL_PROVIDER_RE.search(content)
    ):
        return (
            "Sharing email addresses is not allowed in Zë messages. "
            "Please keep all communication on the platform."
        )

    if OFF_PLATFORM_LINK_RE.search(content) or OFF_PLATFORM_PROMPT_RE.search(content):
        return (
            "Sharing WhatsApp, Telegram, or off-platform contact links is not allowed in Zë messages. "
            "Please keep all communication on the platform."
        )

    scrubbed = CURRENCY_AMOUNT_RE.sub(" ", content)
    scrubbed = TRAILING_CURRENCY_AMOUNT_RE.sub(" ", scrubbed)
    scrubbed = COMMA_NUMBER_RE.sub(" ", scrubbed)
    scrubbed = ISO_DATE_RE.sub(" ", scrubbed)

    if (
        NG_PHONE_RE.search(scrubbed)
        or INTL_PHONE_RE.search(scrubbed)
        or GROUPED_PHONE_RE.search(scrubbed)
        or RAW_LONG_DIGITS_RE.search(scrubbed)
        or WORD_PHONE_RE.search(scrubbed)
    ):
        return (
            "Sharing phone numbers is not allowed in Zë messages. "
            "Please keep all communication on the platform."
        )

    return None


def assert_no_contact_info(text: Optional[str], user_role: UserRole) -> None:
    """Block non-admin users from sending phone numbers, emails, or off-platform links."""
    if user_role in (UserRole.ADMIN, UserRole.SUPER_ADMIN):
        return
    violation = detect_prohibited_contact_info(text)
    if violation:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=violation,
        )
