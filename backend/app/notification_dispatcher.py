"""Durable Web Push outbox dispatcher.

Run once from cron:
    python -m app.notification_dispatcher --limit 20

PostgreSQL row locks allow multiple dispatchers to share the queue safely.
Delivery is at-least-once: a process crash after provider acceptance but
before recording success can result in a duplicate push on lease recovery.
"""
from __future__ import annotations

import argparse
import html
import logging
import random
import socket
import time
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin
from email.utils import parsedate_to_datetime

from sqlalchemy import and_, or_, select

from app.config import settings
from app.db import SessionLocal
from app.models import (
    NotificationDeliveryAttempt,
    NotificationOutbox,
    NotificationPreference,
    PushSubscription,
    User,
)

log = logging.getLogger("notification_dispatcher")
RETRY_DELAYS_SECONDS = (60, 300, 900, 3600, 21600)
LOCK_LEASE = timedelta(minutes=5)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _category_enabled(preference: NotificationPreference | None, category: str, channel: str) -> bool:
    if preference is None:
        return False
    categories = preference.categories if isinstance(preference.categories, dict) else {}
    if not categories.get(category, category != "marketing"):
        return False
    if channel == "push":
        return bool(preference.push_enabled)
    if channel == "email":
        return bool(preference.email_enabled)
    return False


def _claim_batch(limit: int, worker_id: str) -> list[int]:
    now = utcnow()
    reclaim_before = now - LOCK_LEASE
    eligible = or_(
        and_(
            NotificationOutbox.status.in_(("pending", "retry")),
            NotificationOutbox.next_attempt_at <= now,
        ),
        and_(
            NotificationOutbox.status == "processing",
            NotificationOutbox.locked_at <= reclaim_before,
        ),
    )
    with SessionLocal() as db:
        rows = db.scalars(
            select(NotificationOutbox)
            .where(eligible)
            .order_by(NotificationOutbox.next_attempt_at, NotificationOutbox.id)
            .with_for_update(skip_locked=True)
            .limit(max(1, min(limit, 100)))
        ).all()
        ids = []
        for row in rows:
            row.status = "processing"
            row.locked_at = now
            row.locked_by = worker_id
            ids.append(row.id)
        db.commit()
        return ids


def _load_delivery(job_id: int, worker_id: str):
    with SessionLocal() as db:
        job = db.get(NotificationOutbox, job_id)
        if not job or job.status != "processing" or job.locked_by != worker_id:
            return None, "lease_lost"
        user = db.get(User, job.user_id)
        subscription = db.get(PushSubscription, job.subscription_id) if job.subscription_id else None
        preference = db.scalar(
            select(NotificationPreference).where(NotificationPreference.user_id == job.user_id)
        )
        if not user or not user.is_active:
            job.status = "cancelled"
            job.last_error = "recipient_inactive"
            job.locked_at = None
            job.locked_by = None
            db.commit()
            return None, "cancelled"
        if not _category_enabled(preference, job.category, job.channel):
            job.status = "cancelled"
            job.last_error = f"{job.channel}_preference_disabled"
            job.locked_at = None
            job.locked_by = None
            db.commit()
            return None, "cancelled"
        if job.channel == "push":
            if not settings.vapid_public_key.strip() or not settings.vapid_private_key.strip():
                job.status = "cancelled"
                job.last_error = "push_not_configured"
                job.locked_at = None
                job.locked_by = None
                db.commit()
                return None, "cancelled"
            if not subscription or subscription.user_id != job.user_id:
                job.status = "cancelled"
                job.last_error = "subscription_missing"
                job.locked_at = None
                job.locked_by = None
                db.commit()
                return None, "cancelled"
            data = {"endpoint": subscription.endpoint, "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth}}
        elif job.channel == "email":
            from app.email_delivery import email_is_configured
            if not email_is_configured() or not user.email:
                job.status = "cancelled"
                job.last_error = "email_not_configured_or_missing"
                job.locked_at = None
                job.locked_by = None
                db.commit()
                return None, "cancelled"
            data = {"recipient": user.email}
        else:
            job.status = "cancelled"
            job.last_error = "unsupported_channel"
            job.locked_at = None
            job.locked_by = None
            db.commit()
            return None, "cancelled"
        payload = {
            "id": job.id,
            "title": job.title,
            "body": job.body,
            "url": job.target_url,
        }
        return (job.channel, data, payload), None


def _finish_attempt(
    job_id: int,
    worker_id: str,
    *,
    success: bool,
    provider_status: int | None,
    error_code: str,
    duration_ms: int,
    expired: bool = False,
    retryable: bool = False,
    retry_after_seconds: int | None = None,
) -> str:
    with SessionLocal() as db:
        job = db.get(NotificationOutbox, job_id)
        if not job or job.status != "processing" or job.locked_by != worker_id:
            return "lease_lost"

        attempt_number = job.attempts + 1
        if success:
            result = "success"
            job.status = "sent"
            job.sent_at = utcnow()
            job.last_error = ""
        elif expired:
            result = "permanent_failure"
            if job.subscription_id:
                subscription = db.get(PushSubscription, job.subscription_id)
                if subscription:
                    db.delete(subscription)
            job.status = "dead"
            job.last_error = "subscription_expired"
        elif retryable and attempt_number < job.max_attempts:
            result = "retry"
            delay_index = min(attempt_number - 1, len(RETRY_DELAYS_SECONDS) - 1)
            delay = RETRY_DELAYS_SECONDS[delay_index] * random.uniform(0.8, 1.2)
            if retry_after_seconds is not None:
                delay = max(delay, min(max(retry_after_seconds, 1), RETRY_DELAYS_SECONDS[-1]))
            job.status = "retry"
            job.next_attempt_at = utcnow() + timedelta(seconds=delay)
            job.last_error = error_code[:300]
        else:
            result = "permanent_failure"
            job.status = "dead"
            job.last_error = (error_code or "permanent_provider_failure")[:300]

        job.attempts = attempt_number
        job.locked_at = None
        job.locked_by = None
        db.add(NotificationDeliveryAttempt(
            outbox_id=job.id,
            attempt_number=attempt_number,
            result=result,
            provider_status=provider_status,
            error_code=(error_code or "")[:80],
            duration_ms=max(0, duration_ms),
        ))
        db.commit()
        return job.status


def _retry_after(response) -> int | None:
    headers = getattr(response, "headers", None) or {}
    value = headers.get("Retry-After")
    if not value:
        return None
    try:
        return max(1, int(value))
    except (TypeError, ValueError):
        try:
            retry_at = parsedate_to_datetime(value)
            if retry_at.tzinfo is None:
                retry_at = retry_at.replace(tzinfo=timezone.utc)
            return max(1, int((retry_at - utcnow()).total_seconds()))
        except (TypeError, ValueError, OverflowError):
            return None


def _deliver(job_id: int, worker_id: str, webpush, webpush_exception) -> str:
    delivery, skipped = _load_delivery(job_id, worker_id)
    if skipped:
        return skipped
    channel, delivery_data, payload = delivery
    started = time.monotonic()
    if channel == "email":
        try:
            from app.email_delivery import send_transactional_email
            target = urljoin(settings.public_app_url.rstrip("/") + "/", payload["url"].lstrip("/"))
            text_body = f"There is a new update in Communication Portal.\n\nSign in to view it: {target}"
            safe_target = html.escape(target, quote=True)
            html_body = (
                "<p>There is a new update in Communication Portal.</p>"
                f'<p><a href="{safe_target}">Sign in to view the update</a></p>'
            )
            send_transactional_email(
                delivery_data["recipient"],
                "A new update in Communication Portal",
                text_body,
                html_body,
            )
            return _finish_attempt(
                job_id, worker_id, success=True, provider_status=250,
                error_code="", duration_ms=int((time.monotonic() - started) * 1000),
            )
        except Exception as exc:
            return _finish_attempt(
                job_id, worker_id, success=False, provider_status=None,
                error_code=type(exc).__name__, duration_ms=int((time.monotonic() - started) * 1000),
                retryable=True,
            )

    subscription_info = delivery_data
    if not webpush or not webpush_exception:
        return _finish_attempt(
            job_id, worker_id, success=False, provider_status=None,
            error_code="push_sender_unavailable", duration_ms=0, retryable=True,
        )
    try:
        import json
        webpush(
            subscription_info=subscription_info,
            data=json.dumps(payload),
            vapid_private_key=settings.vapid_private_key.replace("\\n", "\n"),
            vapid_claims={"sub": settings.vapid_subject},
            timeout=5,
        )
        return _finish_attempt(
            job_id, worker_id, success=True, provider_status=201,
            error_code="", duration_ms=int((time.monotonic() - started) * 1000),
        )
    except webpush_exception as exc:
        response = getattr(exc, "response", None)
        status = getattr(response, "status_code", None)
        expired = status in {404, 410}
        retryable = status is None or status in {408, 425, 429} or (status is not None and status >= 500)
        code = f"http_{status}" if status else type(exc).__name__
        return _finish_attempt(
            job_id, worker_id, success=False, provider_status=status,
            error_code=code, duration_ms=int((time.monotonic() - started) * 1000),
            expired=expired, retryable=retryable,
            retry_after_seconds=_retry_after(response) if retryable else None,
        )
    except Exception as exc:
        return _finish_attempt(
            job_id, worker_id, success=False, provider_status=None,
            error_code=type(exc).__name__, duration_ms=int((time.monotonic() - started) * 1000),
            retryable=True,
        )


def run_once(limit: int = 20, worker_id: str | None = None) -> dict:
    push_configured = bool(settings.vapid_public_key.strip() and settings.vapid_private_key.strip())
    from app.email_delivery import email_is_configured
    email_configured = email_is_configured()
    if not push_configured and not email_configured:
        return {"claimed": 0, "sent": 0, "retry": 0, "dead": 0, "cancelled": 0, "disabled": True}
    webpush = webpush_exception = None
    WebPushException = None
    if push_configured:
        try:
            from pywebpush import WebPushException, webpush as webpush_sender
            webpush, webpush_exception = webpush_sender, WebPushException
        except ImportError as exc:
            if not email_configured:
                raise RuntimeError("pywebpush is not installed in this environment") from exc

    worker_id = worker_id or f"{socket.gethostname()}-{uuid.uuid4().hex[:12]}"
    job_ids = _claim_batch(limit, worker_id)
    counts = {"claimed": len(job_ids), "sent": 0, "retry": 0, "dead": 0, "cancelled": 0, "lease_lost": 0}
    for job_id in job_ids:
        result = _deliver(job_id, worker_id, webpush, WebPushException)
        if result in counts:
            counts[result] += 1
        else:
            log.warning("Outbox job %s ended in state %s", job_id, result)
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Dispatch due notification outbox jobs once.")
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--worker-id", default=None)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    result = run_once(limit=args.limit, worker_id=args.worker_id)
    print(result)


if __name__ == "__main__":
    main()
