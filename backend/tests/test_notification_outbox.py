from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from conftest import TestSession, make_user
from app.config import settings
from app.models import (
    NotificationDeliveryAttempt,
    NotificationOutbox,
    NotificationPreference,
    PushSubscription,
)
from app.notification_dispatcher import LOCK_LEASE, _claim_batch, _finish_attempt, _retry_after
from app.utils import notify


def _push_setup(monkeypatch):
    monkeypatch.setattr(settings, "vapid_public_key", "test-public-key")
    monkeypatch.setattr(settings, "vapid_private_key", "test-private-key")
    user_id, _, _ = make_user("client")
    with TestSession() as db:
        subscription = PushSubscription(
            user_id=user_id,
            endpoint=f"https://fcm.googleapis.com/fcm/send/{user_id}-outbox-test",
            p256dh="B" * 40,
            auth="A" * 24,
        )
        preference = NotificationPreference(
            user_id=user_id,
            in_app_enabled=True,
            push_enabled=True,
            categories={"messages": True},
        )
        db.add_all([subscription, preference])
        db.commit()
    return user_id


def test_notification_outbox_is_atomic_with_business_transaction(monkeypatch):
    user_id = _push_setup(monkeypatch)

    with TestSession() as db:
        notify(db, user_id, "A private message title", "Do not put this on lock screen", kind="message")
        db.flush()
        staged = db.scalars(select(NotificationOutbox).where(
            NotificationOutbox.user_id == user_id
        )).all()
        assert len(staged) == 1
        assert staged[0].title == "Campaign Services"
        assert "private message" not in staged[0].body.lower()
        db.rollback()

    with TestSession() as db:
        assert db.scalar(select(func.count(NotificationOutbox.id)).where(
            NotificationOutbox.user_id == user_id
        )) == 0

    with TestSession() as db:
        notify(db, user_id, "Another update", "Sensitive content", kind="message")
        db.commit()

    with TestSession() as db:
        job = db.scalar(select(NotificationOutbox).where(NotificationOutbox.user_id == user_id))
        assert job is not None
        assert job.status == "pending"
        assert job.subscription_id is not None
        # Keep this test's committed outbox job from affecting the next
        # dispatcher's batch-claim test in the shared SQLite test database.
        job.status = "sent"
        db.commit()


def test_reused_event_id_does_not_duplicate_device_jobs(monkeypatch):
    user_id = _push_setup(monkeypatch)
    with TestSession() as db:
        notify(db, user_id, "Update", "Private", kind="request", event_id="stable-event-id")
        notify(db, user_id, "Update", "Private", kind="request", event_id="stable-event-id")
        jobs = db.scalars(select(NotificationOutbox).where(
            NotificationOutbox.user_id == user_id,
            NotificationOutbox.event_id == "stable-event-id",
        )).all()
        assert len(jobs) == 1
        db.delete(jobs[0])
        db.commit()


def test_outbox_claim_retry_then_success(monkeypatch):
    user_id = _push_setup(monkeypatch)
    with TestSession() as db:
        subscription = db.scalar(select(PushSubscription).where(PushSubscription.user_id == user_id))
        job = NotificationOutbox(
            event_id="retry-test-event",
            user_id=user_id,
            subscription_id=subscription.id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url="/client/notifications",
            category="messages",
            status="pending",
            attempts=0,
            max_attempts=6,
            next_attempt_at=datetime.now(timezone.utc) - timedelta(seconds=1),
        )
        db.add(job)
        db.commit()
        job_id = job.id

    worker = "test-worker"
    claimed = _claim_batch(10, worker)
    assert job_id in claimed
    assert _finish_attempt(
        job_id, worker, success=False, provider_status=503,
        error_code="http_503", duration_ms=12, retryable=True,
    ) == "retry"

    with TestSession() as db:
        job = db.get(NotificationOutbox, job_id)
        assert job.status == "retry"
        assert job.attempts == 1
        assert db.scalar(select(func.count(NotificationDeliveryAttempt.id)).where(
            NotificationDeliveryAttempt.outbox_id == job_id
        )) == 1
        job.next_attempt_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()

    claimed_again = _claim_batch(10, worker)
    assert job_id in claimed_again
    assert _finish_attempt(
        job_id, worker, success=True, provider_status=201,
        error_code="", duration_ms=8,
    ) == "sent"

    with TestSession() as db:
        job = db.get(NotificationOutbox, job_id)
        assert job.status == "sent"
        assert job.attempts == 2
        assert job.sent_at is not None
        attempts = db.scalars(select(NotificationDeliveryAttempt).where(
            NotificationDeliveryAttempt.outbox_id == job_id
        ).order_by(NotificationDeliveryAttempt.attempt_number)).all()
        assert [attempt.result for attempt in attempts] == ["retry", "success"]


def test_expired_subscription_marks_job_dead(monkeypatch):
    user_id = _push_setup(monkeypatch)
    with TestSession() as db:
        subscription = db.scalar(select(PushSubscription).where(PushSubscription.user_id == user_id))
        job = NotificationOutbox(
            event_id="expired-test-event",
            user_id=user_id,
            subscription_id=subscription.id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url="/client/notifications",
            category="messages",
            status="processing",
            attempts=0,
            max_attempts=6,
            locked_at=datetime.now(timezone.utc),
            locked_by="expired-worker",
        )
        db.add(job)
        db.commit()
        job_id = job.id
        subscription_id = subscription.id

    assert _finish_attempt(
        job_id, "expired-worker", success=False, provider_status=410,
        error_code="http_410", duration_ms=5, expired=True,
    ) == "dead"

    with TestSession() as db:
        assert db.get(PushSubscription, subscription_id) is None
        job = db.get(NotificationOutbox, job_id)
        assert job.status == "dead"
        assert job.last_error == "subscription_expired"
        db.delete(job)
        db.commit()


def test_stale_processing_lease_is_reclaimed(monkeypatch):
    user_id = _push_setup(monkeypatch)
    with TestSession() as db:
        subscription = db.scalar(select(PushSubscription).where(PushSubscription.user_id == user_id))
        job = NotificationOutbox(
            event_id="stale-lease-event",
            user_id=user_id,
            subscription_id=subscription.id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url="/client/notifications",
            category="messages",
            status="processing",
            attempts=1,
            max_attempts=6,
            locked_at=datetime.now(timezone.utc) - LOCK_LEASE - timedelta(seconds=5),
            locked_by="crashed-worker",
        )
        db.add(job)
        db.commit()
        job_id = job.id

    assert _claim_batch(10, "recovery-worker") == [job_id]
    with TestSession() as db:
        job = db.get(NotificationOutbox, job_id)
        assert job.status == "processing"
        assert job.locked_by == "recovery-worker"
        db.delete(job)
        db.commit()


def test_retryable_failure_at_attempt_limit_becomes_dead(monkeypatch):
    user_id = _push_setup(monkeypatch)
    with TestSession() as db:
        subscription = db.scalar(select(PushSubscription).where(PushSubscription.user_id == user_id))
        job = NotificationOutbox(
            event_id="max-attempts-event",
            user_id=user_id,
            subscription_id=subscription.id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url="/client/notifications",
            category="messages",
            status="processing",
            attempts=5,
            max_attempts=6,
            locked_at=datetime.now(timezone.utc),
            locked_by="max-attempt-worker",
        )
        db.add(job)
        db.commit()
        job_id = job.id

    assert _finish_attempt(
        job_id, "max-attempt-worker", success=False, provider_status=503,
        error_code="http_503", duration_ms=20, retryable=True,
    ) == "dead"
    with TestSession() as db:
        job = db.get(NotificationOutbox, job_id)
        assert job.attempts == 6
        assert job.status == "dead"
        db.delete(job)
        db.commit()


def test_worker_without_current_lease_cannot_finish_job(monkeypatch):
    user_id = _push_setup(monkeypatch)
    with TestSession() as db:
        baseline_attempt_count = db.scalar(select(func.count(NotificationDeliveryAttempt.id))) or 0
    with TestSession() as db:
        subscription = db.scalar(select(PushSubscription).where(PushSubscription.user_id == user_id))
        job = NotificationOutbox(
            event_id="lease-owner-event",
            user_id=user_id,
            subscription_id=subscription.id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url="/client/notifications",
            category="messages",
            status="processing",
            attempts=0,
            max_attempts=6,
            locked_at=datetime.now(timezone.utc),
            locked_by="current-worker",
        )
        db.add(job)
        db.commit()
        job_id = job.id

    assert _finish_attempt(
        job_id, "stale-worker", success=True, provider_status=201,
        error_code="", duration_ms=1,
    ) == "lease_lost"
    with TestSession() as db:
        job = db.get(NotificationOutbox, job_id)
        assert job.status == "processing"
        assert job.attempts == 0
        current_attempt_count = db.scalar(select(func.count(NotificationDeliveryAttempt.id))) or 0
        assert current_attempt_count == baseline_attempt_count
        db.delete(job)
        db.commit()


def test_retry_after_supports_seconds_and_http_date():
    from email.utils import format_datetime

    from app.notification_dispatcher import _retry_after

    class Response:
        def __init__(self, value):
            self.headers = {"Retry-After": value}

    assert _retry_after(Response("120")) == 120
    assert _retry_after(Response("not-a-date")) is None
    assert _retry_after(Response(format_datetime(datetime.now(timezone.utc) + timedelta(minutes=3)))) in range(170, 181)
    assert _retry_after(None) is None
