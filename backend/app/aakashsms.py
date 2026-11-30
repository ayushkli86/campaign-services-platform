import httpx
from app.config import settings

class AakashSMS:
    def __init__(self):
        self.base = settings.aakash_sms_base_url.rstrip("/")
        self.token = settings.aakash_sms_auth_token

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
