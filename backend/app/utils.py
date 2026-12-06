"""Small, dependency-free helpers shared by API routers."""

import math
import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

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


def notify(db, user_id: int, title: str, body: str, kind: str = "info", request_id: int | None = None, event_id: str | None = None):
    import uuid
    from app.models import Notification, NotificationPreference
    event_id = event_id or uuid.uuid4().hex
    preference = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == user_id
    ).first()
    category = notification_category(kind)
    categories = preference.categories if preference and isinstance(preference.categories, dict) else {}
    category_enabled = categories.get(category, category != "marketing")
    if preference is None or (preference.in_app_enabled and category_enabled):
        db.add(Notification(user_id=user_id, title=title, body=body, kind=kind, request_id=request_id))
    # External channel jobs share the business transaction. The dispatcher
    # performs provider I/O later; the in-app inbox remains canonical.
    from app.push import stage_push
    from app.email_delivery import stage_notification_email
    stage_push(db, user_id, title, body, request_id, kind=kind, event_id=event_id)
    stage_notification_email(db, user_id, request_id, kind=kind, event_id=event_id)


def notification_category(kind: str) -> str:
    if kind in {"request", "status", "plan", "completed", "revision"}:
        return "requests"
    if kind == "message":
        return "messages"
    if kind in {"file", "deliverable"}:
        return "files"
    if kind in {"quotation", "invoice", "payment", "refund"}:
        return "billing"
    if kind == "sms":
        return "campaigns"
    if kind in {"contact", "operations"}:
        return "operations"
    if kind == "marketing":
        return "marketing"
    return "announcements"


def window_bounds(period: str, start: str | None, end: str | None):
    """Return validated naive-UTC bounds for report/dashboard filters."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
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
        if start is not None or end is not None:
            raise HTTPException(422, "Start and end dates are only valid for a custom period")
        first_this = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        last_prev = first_this - timedelta(microseconds=1)
        first_prev = last_prev.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return first_prev, last_prev
    if period != "custom":
        if period not in mapping:
            raise HTTPException(422, "Unsupported report period")
        if start is not None or end is not None:
            raise HTTPException(422, "Start and end dates are only valid for a custom period")
        return mapping[period]
    if not start or not end:
        raise HTTPException(422, "A custom period requires both start and end dates")
    if len(start) > 40 or len(end) > 40:
        raise HTTPException(422, "Custom date value is too long")

    def parse_bound(value: str) -> datetime:
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(422, "Custom dates must be valid ISO-8601 values")
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(timezone.utc).replace(tzinfo=None)
        return parsed

    lo = parse_bound(start)
    hi = parse_bound(end)
    # Date-only end values represent a complete calendar day. Timestamp values
    # are exact bounds and must not silently include another 24 hours.
    if len(end.strip()) == 10:
        hi += timedelta(days=1)
    if lo >= hi:
        raise HTTPException(422, "Start date must not be after the end date")
    if hi - lo > timedelta(days=366 * 5 + 2):
        raise HTTPException(422, "Custom report range cannot exceed five years")
    return lo, hi


MAX_FINANCIAL_AMOUNT = 2_000_000_000


def money(items, discount: int, tax: int) -> tuple[int, int, int, int]:
    subtotal = sum(i.quantity * i.unit_price for i in items)
    if subtotal > MAX_FINANCIAL_AMOUNT or discount > subtotal or tax > MAX_FINANCIAL_AMOUNT:
        raise HTTPException(422, "Invoice amounts exceed the supported range or discount exceeds subtotal")
    total = subtotal - discount + tax
    if total > MAX_FINANCIAL_AMOUNT:
        raise HTTPException(422, "Invoice total exceeds the supported range")
    return subtotal, discount, tax, total
