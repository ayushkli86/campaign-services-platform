import httpx
import ipaddress
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import SystemSetting


def _setting(db: Session, key: str) -> str:
    row = db.scalar(select(SystemSetting).where(SystemSetting.key == key))
    return (row.value or "").strip() if row else ""


def get_sms_gateway_config(db: Session) -> tuple[str, str]:
    """Return (base_url, token) for the configured SMS gateway.

    Database settings take precedence over environment variables so operators can
    configure the gateway from the admin panel. An empty IP keeps the configured
    environment base URL.
    """
    protocol = (_setting(db, "sms_gateway_protocol") or "https").lower()
    if protocol not in {"http", "https"}:
        protocol = "https"
    ip = _setting(db, "sms_gateway_ip")
    port = _setting(db, "sms_gateway_port")
    token = _setting(db, "sms_gateway_token") or settings.aakash_sms_auth_token

    if ip:
        if "://" in ip:
            base = ip.rstrip("/")
        else:
            host = ip
            if not (ip.startswith("[") and ip.endswith("]")):
                try:
                    parsed_ip = ipaddress.ip_address(ip)
                    if parsed_ip.version == 6:
                        host = f"[{ip}]"
                except ValueError:
                    pass
            base = f"{protocol}://{host}"
            if port:
                base = f"{base}:{port}"
    else:
        base = settings.aakash_sms_base_url

    return base.rstrip("/"), token


class AakashSMS:
    def __init__(self, base_url: str | None = None, token: str | None = None):
        self.base = (base_url if base_url is not None else settings.aakash_sms_base_url).rstrip("/")
        self.token = token if token is not None else settings.aakash_sms_auth_token

    @classmethod
    def from_db(cls, db: Session) -> "AakashSMS":
        base_url, token = get_sms_gateway_config(db)
        return cls(base_url=base_url, token=token)

    async def send(self, recipients: list[str], text: str) -> dict:
        if not self.token:
            raise RuntimeError("AakashSMS token is not configured; live sending is disabled")
        # Verify the current provider documentation before production use.
        payload = {"auth_token": self.token, "to": ",".join(recipients), "text": text}
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(f"{self.base}/sms/v3/send", data=payload)
            response.raise_for_status()
            return response.json()

    async def credits(self) -> dict:
        if not self.token:
            raise RuntimeError("AakashSMS token is not configured")
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(
                f"{self.base}/sms/v1/credit",
                data={"auth_token": self.token},
            )
            response.raise_for_status()
            return response.json()

    async def report(self, page: int = 1) -> dict:
        if not self.token:
            raise RuntimeError("AakashSMS token is not configured")
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(
                f"{self.base}/sms/v1/report/api",
                data={"auth_token": self.token, "page": page},
            )
            response.raise_for_status()
            return response.json()
