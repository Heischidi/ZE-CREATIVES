"""
Paystack payment & transfer service for Zë | Creatives Studio.
Handles bank listing, NUBAN account verification, transfer recipients,
transaction initialization/verification, transfers, and webhook HMAC verification.
"""
import hashlib
import hmac
import logging
import time
from typing import Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

PAYSTACK_API_BASE = "https://api.paystack.co"

# Curated fallback list of major Nigerian banks (official CBN / Paystack codes)
FALLBACK_NIGERIAN_BANKS: list[dict[str, str]] = [
    {"name": "Access Bank", "code": "044"},
    {"name": "Citibank Nigeria", "code": "023"},
    {"name": "Ecobank Nigeria", "code": "050"},
    {"name": "Fidelity Bank", "code": "070"},
    {"name": "First Bank of Nigeria", "code": "011"},
    {"name": "First City Monument Bank (FCMB)", "code": "214"},
    {"name": "Guaranty Trust Bank (GTBank)", "code": "058"},
    {"name": "Keystone Bank", "code": "082"},
    {"name": "Kuda Bank", "code": "50211"},
    {"name": "Moniepoint MFB", "code": "50515"},
    {"name": "OPay Digital Services", "code": "999992"},
    {"name": "PalmPay", "code": "999991"},
    {"name": "Polaris Bank", "code": "076"},
    {"name": "Providus Bank", "code": "101"},
    {"name": "Stanbic IBTC Bank", "code": "221"},
    {"name": "Standard Chartered Bank", "code": "068"},
    {"name": "Sterling Bank", "code": "232"},
    {"name": "Union Bank of Nigeria", "code": "032"},
    {"name": "United Bank for Africa (UBA)", "code": "033"},
    {"name": "Unity Bank", "code": "215"},
    {"name": "Wema Bank", "code": "035"},
    {"name": "Zenith Bank", "code": "057"},
]


class PaystackService:
    def __init__(self) -> None:
        self._banks_cache: Optional[tuple[float, list[dict[str, str]]]] = None

    @property
    def is_configured(self) -> bool:
        return bool(settings.PAYSTACK_SECRET_KEY)

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
            "Content-Type": "application/json",
        }

    async def list_banks(self) -> list[dict[str, str]]:
        """Return Nigerian banks from Paystack (cached 24h) with fallback list."""
        now = time.monotonic()
        if self._banks_cache and self._banks_cache[0] > now:
            return self._banks_cache[1]

        if not self.is_configured:
            return FALLBACK_NIGERIAN_BANKS

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"{PAYSTACK_API_BASE}/bank",
                    params={"country": "nigeria", "perPage": 100},
                    headers=self._headers(),
                )
            if 200 <= resp.status_code < 300:
                raw_data = resp.json().get("data") or []
                banks = [
                    {"name": str(b["name"]), "code": str(b["code"])}
                    for b in raw_data
                    if b.get("name") and b.get("code")
                ]
                if banks:
                    banks.sort(key=lambda item: item["name"].lower())
                    self._banks_cache = (now + 86400, banks)
                    return banks
            logger.warning(f"[PAYSTACK] list_banks returned {resp.status_code}: {resp.text}")
        except Exception as exc:
            logger.warning(f"[PAYSTACK] list_banks failed, using fallback: {exc}")

        return FALLBACK_NIGERIAN_BANKS

    async def resolve_account(self, account_number: str, bank_code: str) -> dict:
        if not self.is_configured:
            raise RuntimeError("Paystack is not configured yet on the server.")

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{PAYSTACK_API_BASE}/bank/resolve",
                params={"account_number": account_number, "bank_code": bank_code},
                headers=self._headers(),
            )
        body = resp.json() if resp.content else {}
        if not (200 <= resp.status_code < 300) or not body.get("status"):
            raise ValueError(
                body.get("message") or "Could not verify bank account details with Paystack."
            )
        return body.get("data") or {}

    async def create_transfer_recipient(
        self,
        name: str,
        account_number: str,
        bank_code: str,
        currency: str = "NGN",
    ) -> dict:
        if not self.is_configured:
            raise RuntimeError("Paystack is not configured yet on the server.")

        payload = {
            "type": "nuban",
            "name": name,
            "account_number": account_number,
            "bank_code": bank_code,
            "currency": currency.upper(),
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{PAYSTACK_API_BASE}/transferrecipient",
                json=payload,
                headers=self._headers(),
            )
        body = resp.json() if resp.content else {}
        if not (200 <= resp.status_code < 300) or not body.get("status"):
            raise ValueError(
                body.get("message") or "Could not create Paystack transfer recipient."
            )
        return body.get("data") or {}

    async def initialize_transaction(
        self,
        email: str,
        amount_ngn: float,
        reference: str,
        callback_url: str,
        metadata: Optional[dict] = None,
    ) -> dict:
        if not self.is_configured:
            raise RuntimeError("Paystack is not configured yet on the server.")

        amount_kobo = int(round(amount_ngn * 100))
        payload = {
            "email": email,
            "amount": amount_kobo,
            "currency": "NGN",
            "reference": reference,
            "callback_url": callback_url,
            "metadata": metadata or {},
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{PAYSTACK_API_BASE}/transaction/initialize",
                json=payload,
                headers=self._headers(),
            )
        body = resp.json() if resp.content else {}
        if not (200 <= resp.status_code < 300) or not body.get("status"):
            raise ValueError(
                body.get("message") or "Could not initialize Paystack checkout."
            )
        return body.get("data") or {}

    async def verify_transaction(self, reference: str) -> dict:
        if not self.is_configured:
            raise RuntimeError("Paystack is not configured yet on the server.")

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                f"{PAYSTACK_API_BASE}/transaction/verify/{reference}",
                headers=self._headers(),
            )
        body = resp.json() if resp.content else {}
        if not (200 <= resp.status_code < 300) or not body.get("status"):
            raise ValueError(
                body.get("message") or "Could not verify Paystack transaction."
            )
        return body.get("data") or {}

    async def initiate_transfer(
        self,
        amount_ngn: float,
        recipient_code: str,
        reason: str,
        reference: str,
    ) -> dict:
        if not self.is_configured:
            raise RuntimeError("Paystack is not configured yet on the server.")

        amount_kobo = int(round(amount_ngn * 100))
        payload = {
            "source": "balance",
            "amount": amount_kobo,
            "recipient": recipient_code,
            "reason": reason[:100],
            "reference": reference,
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{PAYSTACK_API_BASE}/transfer",
                json=payload,
                headers=self._headers(),
            )
        body = resp.json() if resp.content else {}
        if not (200 <= resp.status_code < 300) or not body.get("status"):
            raise ValueError(
                body.get("message") or "Could not initiate Paystack transfer."
            )
        return body.get("data") or {}

    def verify_webhook_signature(self, raw_body: bytes, signature: Optional[str]) -> bool:
        if not self.is_configured or not signature:
            return False
        secret = (settings.PAYSTACK_SECRET_KEY or "").encode("utf-8")
        digest = hmac.new(secret, raw_body, hashlib.sha512).hexdigest()
        return hmac.compare_digest(digest, signature.strip())


paystack_service = PaystackService()
