"""Authenticated Web Push subscriptions and durable outbox administration."""

from __future__ import annotations

from datetime import datetime, timezone
from urllib.parse import urlsplit
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.audit import record
from app.db import get_db
from app.models import NotificationDeliveryAttempt, NotificationOutbox, NotificationPreference, PushSubscription, User
from app.security import current_user, require_roles
from app.utils import notification_category

router = APIRouter(prefix="/api/v1/push", tags=["push notifications"])


class SubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=100)


class SubscriptionIn(BaseModel):
    endpoint: str = Field(min_length=20, max_length=2048)
    keys: SubscriptionKeys
    expirationTime: int | None = Field(default=None, ge=0)


class UnsubscribeIn(BaseModel):
    endpoint: str = Field(min_length=20, max_length=2048)


DEFAULT_CATEGORIES = {
    "requests": True,
    "messages": True,
    "files": True,
    "billing": True,
    "campaigns": True,
    "announcements": True,
    "operations": True,
    "marketing": False,
}


class NotificationPreferencesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    in_app_enabled: bool = True
    push_enabled: bool = False
    email_enabled: bool = False
    categories: dict[str, bool] = Field(default_factory=lambda: dict(DEFAULT_CATEGORIES))

    @field_validator("categories")
    @classmethod
    def validate_categories(cls, value):
        unknown = set(value) - set(DEFAULT_CATEGORIES)
        if unknown:
            raise ValueError("Unsupported notification category")
        return value


def _preference_out(preference: NotificationPreference | None) -> dict:
    categories = dict(DEFAULT_CATEGORIES)
    if preference and isinstance(preference.categories, dict):
        categories.update({key: bool(value) for key, value in preference.categories.items() if key in categories})
    return {
        "in_app_enabled": preference.in_app_enabled if preference else True,
        "push_enabled": preference.push_enabled if preference else False,
        "email_enabled": preference.email_enabled if preference else False,
        "email_configured": _email_is_configured(),
        "categories": categories,
    }


def _email_is_configured() -> bool:
    from app.email_delivery import email_is_configured
    return email_is_configured()


def _validate_endpoint(endpoint: str) -> None:
    try:
        parsed = urlsplit(endpoint)
        host = (parsed.hostname or "").lower().rstrip(".")
        port = parsed.port
    except ValueError:
        raise HTTPException(422, "A valid HTTPS push endpoint is required")

    # Subscription endpoints are supplied by a browser, so do not let an
    # authenticated user turn the push sender into an arbitrary HTTPS client.
    allowed_hosts = (
        "fcm.googleapis.com",
        "push.services.mozilla.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
        "notify.windows.com",
    )
    trusted_host = any(host == domain or host.endswith("." + domain) for domain in allowed_hosts)
    if (parsed.scheme != "https" or not host or not trusted_host or parsed.username
            or parsed.password or port not in (None, 443)):
        raise HTTPException(422, "A valid HTTPS push endpoint is required")


def stage_push(
    db: Session,
    user_id: int,
    title: str,
    body: str,
    request_id: int | None,
    kind: str = "info",
    event_id: str | None = None,
) -> None:
    """Insert per-device delivery jobs in the caller's business transaction.

    The lock-screen content is intentionally generic. A push job is created
    only when push is configured, the account is active, and the account's
    current channel/category preferences allow delivery.
    """
    if not settings.vapid_public_key.strip() or not settings.vapid_private_key.strip():
        return

    user = db.get(User, int(user_id))
    if not user or not user.is_active:
        return

    preference = db.scalar(select(NotificationPreference).where(
        NotificationPreference.user_id == user.id
    ))
    preference_data = _preference_out(preference)
    category = notification_category(kind)
    if not preference_data["push_enabled"] or not preference_data["categories"].get(category, True):
        return

    subscriptions = db.scalars(select(PushSubscription).where(
        PushSubscription.user_id == user.id
    )).all()
    if not subscriptions:
        return

    role_base = "/client" if user.role == "client" else "/admin"
    target_url = (
        f"{role_base}/projects/{int(request_id)}"
        if request_id is not None else f"{role_base}/notifications"
    )
    event_id = event_id or uuid.uuid4().hex
    for subscription in subscriptions:
        already_staged = db.scalar(select(NotificationOutbox.id).where(
            NotificationOutbox.event_id == event_id,
            NotificationOutbox.subscription_id == subscription.id,
            NotificationOutbox.channel == "push",
        ).limit(1))
        if already_staged is not None:
            continue
        db.add(NotificationOutbox(
            event_id=event_id,
            user_id=user.id,
            subscription_id=subscription.id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url=target_url,
            category=category,
            status="pending",
            attempts=0,
            max_attempts=6,
        ))
    db.flush()


@router.get("/config")
def push_config():
    configured = bool(settings.vapid_public_key.strip() and settings.vapid_private_key.strip())
    return {"enabled": configured, "public_key": settings.vapid_public_key if configured else ""}


@router.get("/status")
def push_status(db: Session = Depends(get_db), user: User = Depends(current_user)):
    count = db.scalar(select(PushSubscription.id).where(
        PushSubscription.user_id == user.id
    ).limit(1))
    return {"subscribed": count is not None}


@router.get("/preferences")
def get_notification_preferences(db: Session = Depends(get_db), user: User = Depends(current_user)):
    preference = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id))
    return _preference_out(preference)


@router.get("/admin/deliveries")
def admin_notification_deliveries(
    status: str | None = Query(default=None, pattern="^(pending|processing|retry|sent|dead|cancelled)$"),
    limit: int = Query(default=100, ge=1, le=250),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "super_admin")),
):
    counts = dict(db.execute(
        select(NotificationOutbox.status, func.count(NotificationOutbox.id))
        .group_by(NotificationOutbox.status)
    ).all())
    query = select(NotificationOutbox)
    if status:
        query = query.where(NotificationOutbox.status == status)
    jobs = db.scalars(query.order_by(NotificationOutbox.created_at.desc(), NotificationOutbox.id.desc()).limit(limit)).all()
    job_ids = [job.id for job in jobs]
    attempts = db.scalars(select(NotificationDeliveryAttempt).where(
        NotificationDeliveryAttempt.outbox_id.in_(job_ids)
    ).order_by(NotificationDeliveryAttempt.attempted_at.desc())).all() if job_ids else []
    by_job: dict[int, list[dict]] = {}
    for attempt in attempts:
        by_job.setdefault(attempt.outbox_id, []).append({
            "attempt_number": attempt.attempt_number,
            "result": attempt.result,
            "provider_status": attempt.provider_status,
            "error_code": attempt.error_code,
            "duration_ms": attempt.duration_ms,
            "attempted_at": attempt.attempted_at,
        })
    return {
        "summary": {key: counts.get(key, 0) for key in ("pending", "processing", "retry", "sent", "dead", "cancelled")},
        "items": [{
            "id": job.id,
            "user_id": job.user_id,
            "channel": job.channel,
            "category": job.category,
            "status": job.status,
            "attempts": job.attempts,
            "max_attempts": job.max_attempts,
            "last_error": job.last_error,
            "created_at": job.created_at,
            "sent_at": job.sent_at,
            "delivery_attempts": by_job.get(job.id, []),
        } for job in jobs],
    }


@router.post("/admin/deliveries/{job_id}/retry")
def retry_notification_delivery(
    job_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "super_admin")),
):
    job = db.scalar(select(NotificationOutbox).where(NotificationOutbox.id == job_id).with_for_update())
    if not job:
        raise HTTPException(404, "Delivery job not found")
    if job.status != "dead":
        raise HTTPException(409, "Only permanently failed delivery jobs can be retried manually")
    # Keep attempt numbers monotonic so the append-only attempt history remains
    # valid under its (outbox_id, attempt_number) uniqueness constraint.
    job.max_attempts = max(job.max_attempts, job.attempts + 1)
    job.status = "pending"
    job.next_attempt_at = datetime.now(timezone.utc)
    job.locked_at = None
    job.locked_by = None
    job.last_error = "Manual retry requested"
    record(db, user, "notification_delivery_retry_requested", "notification_delivery", job.id, "dead", "pending")
    db.commit()
    return {"id": job.id, "status": job.status, "max_attempts": job.max_attempts}


@router.put("/preferences")
def update_notification_preferences(
    data: NotificationPreferencesIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if data.email_enabled and not _email_is_configured():
        raise HTTPException(409, "Email notifications are not configured on this server")
    preference = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id))
    if not preference:
        preference = NotificationPreference(user_id=user.id)
        db.add(preference)
    preference.in_app_enabled = data.in_app_enabled
    preference.push_enabled = data.push_enabled
    preference.email_enabled = data.email_enabled
    preference.categories = {**DEFAULT_CATEGORIES, **data.categories}
    db.commit()
    return _preference_out(preference)


@router.post("/subscribe", status_code=201)
def subscribe(
    data: SubscriptionIn,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    _validate_endpoint(data.endpoint)
    existing = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if existing:
        existing.user_id = user.id
        existing.p256dh = data.keys.p256dh
        existing.auth = data.keys.auth
        existing.expiration_time = data.expirationTime
        existing.user_agent = (request.headers.get("user-agent") or "")[:500]
    else:
        db.add(PushSubscription(
            user_id=user.id,
            endpoint=data.endpoint,
            p256dh=data.keys.p256dh,
            auth=data.keys.auth,
            expiration_time=data.expirationTime,
            user_agent=(request.headers.get("user-agent") or "")[:500],
        ))
    preference = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id))
    if not preference:
        preference = NotificationPreference(user_id=user.id)
        db.add(preference)
    preference.push_enabled = True
    db.commit()
    return {"subscribed": True}


@router.post("/unsubscribe")
def unsubscribe(
    data: UnsubscribeIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    _validate_endpoint(data.endpoint)
    db.execute(delete(PushSubscription).where(
        PushSubscription.user_id == user.id,
        PushSubscription.endpoint == data.endpoint,
    ))
    remaining = db.scalar(select(PushSubscription.id).where(PushSubscription.user_id == user.id).limit(1))
    if remaining is None:
        preference = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id))
        if preference:
            preference.push_enabled = False
    db.commit()
    return {"subscribed": False}