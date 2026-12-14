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


def notify_many(db, user_ids, title: str, body: str, kind: str = "info",
                request_id: int | None = None, event_id: str | None = None) -> None:
    """Stage notifications for many users with bounded, batched DB queries.

    This is used by realtime fan-out paths where calling ``notify`` once per
    recipient caused repeated preference, account, subscription and outbox
    lookups. All rows remain in the caller's transaction.
    """
    import uuid
    from sqlalchemy import select
    from app.models import (
        Notification, NotificationOutbox, NotificationPreference,
        PushSubscription, User,
    )
    from app.email_delivery import email_is_configured

    ids = {int(user_id) for user_id in user_ids}
    if not ids:
        return
    users = db.scalars(select(User).where(User.id.in_(ids), User.is_active.is_(True))).all()
    if not users:
        return
    preferences = db.scalars(
        select(NotificationPreference).where(NotificationPreference.user_id.in_([u.id for u in users]))
    ).all()
    by_user = {preference.user_id: preference for preference in preferences}
    category = notification_category(kind)
    event_id = event_id or uuid.uuid4().hex

    in_app_users = []
    push_users = []
    email_users = []
    for user in users:
        preference = by_user.get(user.id)
        categories = preference.categories if preference and isinstance(preference.categories, dict) else {}
        category_enabled = categories.get(category, category != "marketing")
        if preference is None or (preference.in_app_enabled and category_enabled):
            in_app_users.append(user)
        if (settings.vapid_public_key.strip() and settings.vapid_private_key.strip()
                and preference and preference.push_enabled and category_enabled):
            push_users.append(user)
        if (email_is_configured() and preference and preference.email_enabled and category_enabled):
            email_users.append(user)

    for user in in_app_users:
        db.add(Notification(user_id=user.id, title=title, body=body, kind=kind, request_id=request_id))

    if push_users:
        push_ids = [user.id for user in push_users]
        subscriptions = db.scalars(
            select(PushSubscription).where(PushSubscription.user_id.in_(push_ids))
        ).all()
        subscription_ids = [subscription.id for subscription in subscriptions]
        already = set()
        if subscription_ids:
            already = set(db.scalars(
                select(NotificationOutbox.subscription_id).where(
                    NotificationOutbox.event_id == event_id,
                    NotificationOutbox.channel == "push",
                    NotificationOutbox.subscription_id.in_(subscription_ids),
                )
            ).all())
        user_by_id = {user.id: user for user in push_users}
        for subscription in subscriptions:
            if subscription.id in already:
                continue
            user = user_by_id.get(subscription.user_id)
            if user is None:
                continue
            role_base = "/client" if user.role == "client" else "/admin"
            target = (f"{role_base}/projects/{int(request_id)}" if request_id is not None
                      else f"{role_base}/notifications")
            db.add(NotificationOutbox(
                event_id=event_id, user_id=user.id, subscription_id=subscription.id,
                channel="push", title="Campaign Services",
                body="Open Campaign Services to view the latest update.",
                target_url=target, category=category, status="pending", attempts=0, max_attempts=6,
            ))

    if email_users:
        email_ids = [user.id for user in email_users]
        already_email = set(db.scalars(
            select(NotificationOutbox.user_id).where(
                NotificationOutbox.event_id == event_id,
                NotificationOutbox.channel == "email",
                NotificationOutbox.subscription_id.is_(None),
                NotificationOutbox.user_id.in_(email_ids),
            )
        ).all())
        for user in email_users:
            if user.id in already_email:
                continue
            role_base = "/client" if user.role == "client" else "/admin"
            target = (f"{role_base}/projects/{int(request_id)}" if request_id is not None
                      else f"{role_base}/notifications")
            db.add(NotificationOutbox(
                event_id=event_id, user_id=user.id, subscription_id=None,
                channel="email", title="Campaign Services update",
                body="Sign in to Campaign Services to view the latest update.",
                target_url=target, category=category, status="pending", attempts=0, max_attempts=6,
            ))
    db.flush()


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
