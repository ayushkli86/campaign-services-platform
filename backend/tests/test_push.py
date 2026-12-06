from conftest import TestSession, auth, login, make_user
from app.models import AuditLog, Notification, NotificationOutbox, NotificationPreference
from app.utils import notify


def subscription_payload(endpoint):
    return {
        "endpoint": endpoint,
        "keys": {
            "p256dh": "B" * 88,
            "auth": "A" * 24,
        },
        "expirationTime": None,
    }


def test_push_subscription_belongs_to_authenticated_account(client):
    _, email_a, password_a = make_user("client")
    _, email_b, password_b = make_user("client")
    token_a = login(client, email_a, password_a)
    token_b = login(client, email_b, password_b)
    endpoint = "https://fcm.googleapis.com/fcm/send/test-subscription-owner"

    response = client.post(
        "/api/v1/push/subscribe",
        json=subscription_payload(endpoint),
        headers=auth(token_a),
    )
    assert response.status_code == 201, response.text
    assert client.get("/api/v1/push/status", headers=auth(token_a)).json() == {
        "subscribed": True
    }
    assert client.get("/api/v1/push/status", headers=auth(token_b)).json() == {
        "subscribed": False
    }

    # A different account cannot remove another account's subscription.
    response = client.post(
        "/api/v1/push/unsubscribe",
        json={"endpoint": endpoint},
        headers=auth(token_b),
    )
    assert response.status_code == 200
    assert client.get("/api/v1/push/status", headers=auth(token_a)).json() == {
        "subscribed": True
    }

    response = client.post(
        "/api/v1/push/unsubscribe",
        json={"endpoint": endpoint},
        headers=auth(token_a),
    )
    assert response.status_code == 200
    assert client.get("/api/v1/push/status", headers=auth(token_a)).json() == {
        "subscribed": False
    }


def test_push_subscription_rejects_malformed_port(client):
    _, email, password = make_user("client")
    token = login(client, email, password)

    response = client.post(
        "/api/v1/push/subscribe",
        json=subscription_payload("https://fcm.googleapis.com:not-a-port/send/test"),
        headers=auth(token),
    )
    assert response.status_code == 422


def test_notification_preferences_default_and_update_are_account_scoped(client):
    user_id, email, password = make_user("client")
    _, other_email, other_password = make_user("client")
    token = login(client, email, password)
    other_token = login(client, other_email, other_password)

    defaults = client.get("/api/v1/push/preferences", headers=auth(token))
    assert defaults.status_code == 200
    assert defaults.json()["in_app_enabled"] is True
    assert defaults.json()["push_enabled"] is False
    assert defaults.json()["email_enabled"] is False
    assert defaults.json()["categories"]["requests"] is True
    assert defaults.json()["categories"]["marketing"] is False

    updated = client.put("/api/v1/push/preferences", headers=auth(token), json={
        "in_app_enabled": True,
        "push_enabled": True,
        "categories": {"messages": False, "marketing": True},
    })
    assert updated.status_code == 200, updated.text
    assert updated.json()["categories"]["requests"] is True
    assert updated.json()["categories"]["messages"] is False
    assert updated.json()["categories"]["marketing"] is True

    other = client.get("/api/v1/push/preferences", headers=auth(other_token)).json()
    assert other["in_app_enabled"] is True
    assert other["push_enabled"] is False

    invalid = client.put("/api/v1/push/preferences", headers=auth(token), json={
        "categories": {"all_notifications": False},
    })
    assert invalid.status_code == 422
    email_unconfigured = client.put("/api/v1/push/preferences", headers=auth(token), json={
        "email_enabled": True,
    })
    assert email_unconfigured.status_code == 409

    with TestSession() as db:
        notify(db, user_id, "Message muted", "This should not persist", kind="message")
        notify(db, user_id, "Request retained", "This category is enabled", kind="request")
        db.commit()
        rows = db.query(Notification).filter(Notification.user_id == user_id).all()
        assert [row.title for row in rows] == ["Request retained"]

    disabled = client.put("/api/v1/push/preferences", headers=auth(token), json={
        "in_app_enabled": False,
        "push_enabled": True,
        "categories": {"requests": True},
    })
    assert disabled.status_code == 200
    with TestSession() as db:
        notify(db, user_id, "Inbox disabled", "This should not persist", kind="request")
        db.commit()
        rows = db.query(Notification).filter(Notification.user_id == user_id).all()
        assert [row.title for row in rows] == ["Request retained"]


def test_category_preferences_control_persistent_push_outbox(client, monkeypatch):
    from sqlalchemy import select
    from app.config import settings
    from app.models import NotificationOutbox, PushSubscription, User

    user_id, email, password = make_user("client")
    token = login(client, email, password)
    monkeypatch.setattr(settings, "vapid_public_key", "test-public-key")
    monkeypatch.setattr(settings, "vapid_private_key", "test-private-key")
    response = client.put("/api/v1/push/preferences", headers=auth(token), json={
        "push_enabled": True,
        "categories": {"messages": False},
    })
    assert response.status_code == 200
    assert response.json()["push_enabled"] is True
    assert settings.vapid_public_key == "test-public-key"
    assert settings.vapid_private_key == "test-private-key"
    with TestSession() as db:
        db.add(PushSubscription(
            user_id=user_id,
            endpoint=f"https://fcm.googleapis.com/fcm/send/{user_id}-category-test",
            p256dh="B" * 40,
            auth="A" * 24,
        ))
        db.flush()
        stored = db.query(NotificationPreference).filter(NotificationPreference.user_id == user_id).one()
        assert stored.push_enabled is True
        assert stored.categories["requests"] is True
        assert db.query(PushSubscription).filter(PushSubscription.user_id == user_id).count() == 1
        assert db.get(User, user_id).is_active is True
        assert stored.categories["requests"] is True
        notify(db, user_id, "Muted message", "Private body", kind="message")
        notify(db, user_id, "Request alert", "Private body", kind="request")
        db.flush()
        queued = db.scalars(select(NotificationOutbox).where(
            NotificationOutbox.user_id == user_id
        )).all()
        assert [item.category for item in queued] == ["requests"]


def test_admin_delivery_monitor_and_manual_retry_are_protected_and_audited(client):
    _, admin_email, admin_password = make_user("admin")
    _, manager_email, manager_password = make_user("manager")
    client_id, client_email, client_password = make_user("client")
    admin_token = login(client, admin_email, admin_password)
    manager_token = login(client, manager_email, manager_password)
    client_token = login(client, client_email, client_password)
    dead_before = client.get("/api/v1/push/admin/deliveries", headers=auth(admin_token)).json()["summary"]["dead"]
    with TestSession() as db:
        failed = NotificationOutbox(
            event_id="manual-retry-test",
            user_id=client_id,
            channel="push",
            title="Campaign Services",
            body="Open Campaign Services to view the latest update.",
            target_url="/admin/notifications",
            category="requests",
            status="dead",
            attempts=6,
            max_attempts=6,
            last_error="http_503",
        )
        db.add(failed)
        db.commit()
        failed_id = failed.id

    report = client.get("/api/v1/push/admin/deliveries?status=dead", headers=auth(admin_token))
    assert report.status_code == 200, report.text
    assert report.json()["summary"]["dead"] == dead_before + 1
    assert report.json()["items"][0]["id"] == failed_id
    assert client.get("/api/v1/push/admin/deliveries", headers=auth(client_token)).status_code == 403
    assert client.get("/api/v1/push/admin/deliveries", headers=auth(manager_token)).status_code == 403

    retried = client.post(f"/api/v1/push/admin/deliveries/{failed_id}/retry", headers=auth(admin_token))
    assert retried.status_code == 200, retried.text
    assert retried.json()["status"] == "pending"
    assert retried.json()["max_attempts"] == 7
    assert client.post(f"/api/v1/push/admin/deliveries/{failed_id}/retry", headers=auth(admin_token)).status_code == 409
    with TestSession() as db:
        assert db.get(NotificationOutbox, failed_id).status == "pending"
        assert db.query(AuditLog).filter(AuditLog.action == "notification_delivery_retry_requested").count() == 1


def test_email_channel_is_opt_in_and_requires_secure_smtp_configuration(client, monkeypatch):
    from app.config import settings

    _, email, password = make_user("client")
    token = login(client, email, password)
    unavailable = client.put("/api/v1/push/preferences", headers=auth(token), json={"email_enabled": True})
    assert unavailable.status_code == 409

    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_from", "Campaign Services <updates@example.test>")
    monkeypatch.setattr(settings, "public_app_url", "https://campaign.example.test")
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr(settings, "smtp_ssl", False)
    enabled = client.put("/api/v1/push/preferences", headers=auth(token), json={"email_enabled": True})
    assert enabled.status_code == 200, enabled.text
    assert enabled.json()["email_enabled"] is True
    assert enabled.json()["email_configured"] is True
