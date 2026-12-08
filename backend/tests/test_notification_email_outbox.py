from datetime import datetime, timezone

from sqlalchemy import select

from conftest import TestSession, make_user
from app.config import settings
from app.models import NotificationDeliveryAttempt, NotificationOutbox, NotificationPreference
from app.notification_dispatcher import _deliver
from app.utils import notify


def _configure_email(monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_from", "Campaign Services <updates@example.test>")
    monkeypatch.setattr(settings, "smtp_username", "")
    monkeypatch.setattr(settings, "smtp_password", "")
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr(settings, "smtp_ssl", False)
    monkeypatch.setattr(settings, "smtp_timeout", 8)
    monkeypatch.setattr(settings, "public_app_url", "https://campaign.example.test")


def _email_user():
    user_id, _, _ = make_user("client")
    with TestSession() as db:
        db.add(NotificationPreference(
            user_id=user_id,
            in_app_enabled=True,
            push_enabled=False,
            email_enabled=True,
            categories={"messages": True, "requests": True},
        ))
        db.commit()
    return user_id


def test_email_outbox_is_opt_in_private_and_transactional(monkeypatch):
    _configure_email(monkeypatch)
    user_id = _email_user()

    with TestSession() as db:
        notify(db, user_id, "New private message", "Never email this message body", kind="message", request_id=7)
        db.flush()
        jobs = db.scalars(select(NotificationOutbox).where(NotificationOutbox.user_id == user_id)).all()
        assert len(jobs) == 1
        assert jobs[0].channel == "email"
        assert jobs[0].subscription_id is None
        assert jobs[0].title == "Campaign Services update"
        assert "private message" not in jobs[0].body.lower()
        assert jobs[0].target_url == "/client/projects/7"
        db.rollback()

    with TestSession() as db:
        assert db.scalars(select(NotificationOutbox).where(NotificationOutbox.user_id == user_id)).all() == []

    with TestSession() as db:
        notify(db, user_id, "New private message", "Never email this message body", kind="message", request_id=7)
        db.commit()

    with TestSession() as db:
        jobs = db.scalars(select(NotificationOutbox).where(NotificationOutbox.user_id == user_id)).all()
        assert len(jobs) == 1
        assert jobs[0].status == "pending"


def test_shared_event_id_creates_email_job_for_each_recipient(monkeypatch):
    _configure_email(monkeypatch)
    first_user = _email_user()
    second_user = _email_user()
    with TestSession() as db:
        notify(db, first_user, "Update", "Private", kind="request", event_id="broadcast-event")
        notify(db, second_user, "Update", "Private", kind="request", event_id="broadcast-event")
        first_jobs = db.scalars(select(NotificationOutbox).where(
            NotificationOutbox.user_id == first_user,
            NotificationOutbox.event_id == "broadcast-event",
            NotificationOutbox.channel == "email",
        )).all()
        second_jobs = db.scalars(select(NotificationOutbox).where(
            NotificationOutbox.user_id == second_user,
            NotificationOutbox.event_id == "broadcast-event",
            NotificationOutbox.channel == "email",
        )).all()
        assert len(first_jobs) == 1
        assert len(second_jobs) == 1
        db.rollback()


def test_email_category_preference_blocks_outbox(monkeypatch):
    _configure_email(monkeypatch)
    user_id = _email_user()
    with TestSession() as db:
        preference = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user_id))
        preference.categories = {"messages": False, "requests": True}
        db.commit()

    with TestSession() as db:
        notify(db, user_id, "Muted message", "Private content", kind="message")
        db.flush()
        assert db.scalars(select(NotificationOutbox).where(NotificationOutbox.user_id == user_id)).all() == []


def test_email_outbox_dispatch_uses_generic_content_and_records_success(monkeypatch):
    _configure_email(monkeypatch)
    user_id = _email_user()
    sent = []

    def fake_send(recipient, subject, text_body, html_body):
        sent.append((recipient, subject, text_body, html_body))

    monkeypatch.setattr("app.email_delivery.send_transactional_email", fake_send)
    with TestSession() as db:
        job = NotificationOutbox(
            event_id="email-dispatch-test",
            user_id=user_id,
            subscription_id=None,
            channel="email",
            title="Campaign Services update",
            body="Sign in to Campaign Services to view the latest update.",
            target_url="/client/notifications",
            category="messages",
            status="processing",
            attempts=0,
            max_attempts=6,
            locked_at=datetime.now(timezone.utc),
            locked_by="email-test-worker",
        )
        db.add(job)
        db.commit()
        job_id = job.id

    result = _deliver(job_id, "email-test-worker", None, None)
    assert result == "sent"
    assert len(sent) == 1
    recipient, subject, text_body, html_body = sent[0]
    assert recipient.endswith("@example.com")
    assert subject == "A new update in Communication Portal"
    assert "Private" not in text_body
    assert "https://campaign.example.test/client/notifications" in text_body
    assert "https://campaign.example.test/client/notifications" in html_body
    with TestSession() as db:
        job = db.get(NotificationOutbox, job_id)
        assert job.status == "sent"
        assert job.sent_at is not None
        attempts = db.scalars(select(NotificationDeliveryAttempt).where(
            NotificationDeliveryAttempt.outbox_id == job_id
        )).all()
        assert len(attempts) == 1
        assert attempts[0].result == "success"