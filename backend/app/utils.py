"""Small, dependency-free helpers shared by API routers."""

import math
import re
import secrets
from datetime import datetime, timedelta, timezone

from app.config import settings

GSM7 = (
    "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\x1bÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?"
    "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
)
GSM7_SET = set(GSM7)

ALLOWED_EXTENSIONS = {
    "image": {".png", ".jpg", ".jpeg", ".webp", ".gif"},
    "video": {".mp4", ".mov", ".webm", ".mkv"},
    "document": {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt", ".zip", ".psd", ".ai"},
}
ALL_EXTENSIONS = set().union(*ALLOWED_EXTENSIONS.values())


def normalize_nepali_phone(value: str) -> str | None:
    """Return canonical 977XXXXXXXXX number, or None when invalid."""
    raw = re.sub(r"[\s\-()]", "", (value or "").strip())
    if raw.startswith("+"):
        raw = raw[1:]
    if raw.startswith("977") and len(raw) == 13:
        raw = raw[3:]
    if not raw.isdigit():
        return None
    if re.fullmatch(r"9[6-8]\d{8}", raw):          # Nepali mobile
        return "977" + raw
    if re.fullmatch(r"0\d{7,8}", raw):             # Nepali landline
        return "977" + raw[1:]
    return None


def sms_encoding(text: str) -> tuple[str, int, int]:
    """Return (encoding, segments, single-message character limit)."""
    if all(ch in GSM7_SET or ch in "\f^{}\\[~]|€" for ch in text):
        encoding, single, multi = "gsm7", 160, 153
    else:
        encoding, single, multi = "unicode", 70, 67
    units = sum(2 if ord(ch) > 0xFFFF else 1 for ch in text) if encoding == "unicode" else len(text)
    segments = 1 if units <= single else math.ceil(units / multi)
    return encoding, segments, segments


def validate_filename(filename: str) -> str:
    """Return a safe base name; reject path traversal and disallowed types."""
    name = (filename or "").replace("\\", "/").split("/")[-1]
    if not name or name in {".", ".."} or "\x00" in name:
        raise ValueError("Invalid filename")
    lowered = name.lower()
    if not any(lowered.endswith(ext) for ext in ALL_EXTENSIONS):
        raise ValueError("File type is not allowed")
    return name


def private_filename(original: str) -> str:
    suffix = original.rsplit(".", 1)[-1].lower() if "." in original else "bin"
    return f"{secrets.token_hex(16)}.{suffix}"


def get_or_create_profile(db, user):
    from app.models import UserProfile
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        db.flush()
    return profile


def notify(db, user_id: int, title: str, body: str, kind: str = "info", request_id: int | None = None):
    from app.models import Notification
    db.add(Notification(user_id=user_id, title=title, body=body, kind=kind, request_id=request_id))


def window_bounds(period: str, start: str | None, end: str | None):
    """Return naive UTC datetime bounds for dashboard filters."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if period == "custom" and start and end:
        return datetime.fromisoformat(start), datetime.fromisoformat(end) + timedelta(days=1)
    mapping = {
        "today": (now.replace(hour=0, minute=0, second=0, microsecond=0), now),
        "yesterday": (now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=1),
                      now.replace(hour=0, minute=0, second=0, microsecond=0)),
        "7d": (now - timedelta(days=7), now),
        "30d": (now - timedelta(days=30), now),
        "90d": (now - timedelta(days=90), now),
        "month": (now.replace(day=1, hour=0, minute=0, second=0, microsecond=0), now),
    }
    if period == "previous_month":
        first_this = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        last_prev = first_this - timedelta(microseconds=1)
        first_prev = last_prev.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return first_prev, last_prev
    return mapping.get(period, mapping["30d"])


def money(items, discount: int, tax: int) -> tuple[int, int, int, int]:
    subtotal = sum(i.quantity * i.unit_price for i in items)
    total = max(0, subtotal - discount) + tax
    return subtotal, discount, tax, total
