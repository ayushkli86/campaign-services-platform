from conftest import TestSession, auth, expired_token, login, make_user, register, unique_email
from sqlalchemy import select
from app.config import settings
from app.email_delivery import EmailDeliveryError
from app.models import AuthToken, Notification, User


def test_register_login_and_duplicate_registration(client):
    email, password = register(client, "auth")
    assert login(client, email, password)

    duplicate = client.post(
        "/api/v1/auth/register",
        json={"name": "Dup", "email": email, "password": password},
    )
    assert duplicate.status_code == 409

    bad = client.post(
        "/api/v1/auth/login", json={"email": email, "password": "totally-wrong"}
    )
    assert bad.status_code == 401


def test_expired_token_and_inactive_user_are_rejected(client):
    user_id, email, password = make_user("client")
    response = client.get("/api/v1/auth/me", headers=auth(expired_token(user_id)))
    assert response.status_code == 401

    token = login(client, email, password)
    with TestSession() as db:
        db.get(User, user_id).is_active = False
        db.commit()
    assert client.get("/api/v1/auth/me", headers=auth(token)).status_code == 401


def test_role_restrictions_and_profile(client):
    _, email, password = make_user("staff")
    staff_token = login(client, email, password)
    assert client.get("/api/v1/admin/overview", headers=auth(staff_token)).status_code == 200
    assert client.post("/api/v1/admin/staff", headers=auth(staff_token),
                       json={"name": "X", "email": unique_email("x"),
                             "password": "A-Strong-Test-Password-123!", "role": "admin"}).status_code == 403

    client_email, client_password = register(client, "profile")
    client_token = login(client, client_email, client_password)
    assert client.get("/api/v1/admin/overview", headers=auth(client_token)).status_code == 403
    assert client.get("/api/v1/admin/clients", headers=auth(client_token)).status_code == 403

    updated = client.patch("/api/v1/client/profile", headers=auth(client_token),
                           json={"name": "Renamed", "phone": "9800000000",
                                 "address": "Kathmandu", "organization": "Test Org"})
    assert updated.status_code == 200, updated.text
    profile = client.get("/api/v1/client/profile", headers=auth(client_token)).json()
    assert profile["name"] == "Renamed" and profile["organization"] == "Test Org"


def test_admin_notification_broadcast_targets_only_active_clients(client):
    client_id, client_email, client_password = make_user("client")
    inactive_id, inactive_email, inactive_password = make_user("client")
    _, staff_email, staff_password = make_user("staff")
    _, admin_email, admin_password = make_user("admin")
    with TestSession() as db:
        db.get(User, inactive_id).is_active = False
        db.commit()
        active_client_ids = set(db.scalars(
            select(User.id).where(User.role == "client", User.is_active.is_(True))
        ).all())

    admin_token = login(client, admin_email, admin_password)
    title = f"Maintenance {unique_email('broadcast')}"
    response = client.post(
        "/api/v1/admin/notifications/broadcast",
        headers=auth(admin_token),
        json={"title": title, "body": "The portal will be unavailable briefly.", "priority": "important"},
    )
    assert response.status_code == 201, response.text
    assert response.json() == {"sent": len(active_client_ids), "priority": "important"}

    with TestSession() as db:
        delivered = db.scalars(select(Notification).where(Notification.title == title)).all()
        assert {item.user_id for item in delivered} == active_client_ids
        assert all(item.kind == "important" and item.is_read is False for item in delivered)

    client_token = login(client, client_email, client_password)
    notifications = client.get("/api/v1/client/notifications", headers=auth(client_token))
    assert notifications.status_code == 200
    assert any(item["title"] == title for item in notifications.json())

    staff_token = login(client, staff_email, staff_password)
    forbidden = client.post(
        "/api/v1/admin/notifications/broadcast",
        headers=auth(staff_token),
        json={"title": "Staff cannot broadcast", "body": "No access", "priority": "info"},
    )
    assert forbidden.status_code == 403

    invalid = client.post(
        "/api/v1/admin/notifications/broadcast",
        headers=auth(admin_token),
        json={"title": "Bad priority", "body": "Invalid kind", "priority": "critical"},
    )
    assert invalid.status_code == 422


def test_admin_notification_read_actions_are_scoped_to_own_account(client):
    admin_id, admin_email, admin_password = make_user("admin")
    other_admin_id, other_email, other_password = make_user("admin")
    client_id, client_email, client_password = make_user("client")
    with TestSession() as db:
        own = Notification(user_id=admin_id, title="Own alert", body="Details", kind="important")
        other = Notification(user_id=other_admin_id, title="Private alert", body="Details")
        client_note = Notification(user_id=client_id, title="Client alert", body="Details")
        db.add_all([own, other, client_note])
        db.commit()
        own_id, other_id, client_note_id = own.id, other.id, client_note.id

    admin_token = login(client, admin_email, admin_password)
    other_token = login(client, other_email, other_password)
    client_token = login(client, client_email, client_password)

    listed = client.get("/api/v1/admin/notifications?unread_only=true", headers=auth(admin_token))
    assert listed.status_code == 200
    assert [row["id"] for row in listed.json()] == [own_id]
    assert client.post(f"/api/v1/admin/notifications/{own_id}/read", headers=auth(admin_token)).status_code == 200
    assert client.post(f"/api/v1/admin/notifications/{other_id}/read", headers=auth(admin_token)).status_code == 404
    assert client.post(f"/api/v1/admin/notifications/{client_note_id}/read", headers=auth(admin_token)).status_code == 404
    assert client.post("/api/v1/admin/notifications/read-all", headers=auth(other_token)).status_code == 200
    assert client.post("/api/v1/admin/notifications/read-all", headers=auth(client_token)).status_code == 403

    with TestSession() as db:
        assert db.get(Notification, own_id).is_read is True
        assert db.get(Notification, other_id).is_read is True
        assert db.get(Notification, client_note_id).is_read is False


def test_email_verification_and_password_reset_flow(client):
    email, password = register(client, "verify")
    token = login(client, email, password)

    issued = client.post("/api/v1/auth/request-email-verification", headers=auth(token))
    assert issued.status_code == 200
    verify_token = issued.json()["token"]
    verified = client.post("/api/v1/auth/verify-email", headers=auth(token), json={"token": verify_token})
    assert verified.status_code == 200 and verified.json()["email_verified"] is True

    reset = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    assert reset.status_code == 200
    reset_token = reset.json()["token"]
    new_password = "Another-Strong-Password-456!"
    changed = client.post("/api/v1/auth/reset-password", json={"token": reset_token, "new_password": new_password})
    assert changed.status_code == 200
    assert login(client, email, new_password)
    assert client.post("/api/v1/auth/reset-password", json={"token": reset_token, "new_password": new_password}).status_code == 400


def test_auth_tokens_and_passwords_are_not_accepted_from_query_parameters(client):
    email, password = register(client, "query-token")
    token = login(client, email, password)
    issued = client.post("/api/v1/auth/request-email-verification", headers=auth(token))
    verify_token = issued.json()["token"]

    query_verify = client.post(
        f"/api/v1/auth/verify-email?token={verify_token}", headers=auth(token)
    )
    assert query_verify.status_code == 422

    query_reset = client.post(
        f"/api/v1/auth/reset-password?token={verify_token}&new_password=Another-Strong-Password-456!"
    )
    assert query_reset.status_code == 422


def test_new_reset_request_invalidates_previous_token(client):
    email, password = register(client, "latest-reset")
    first = client.post("/api/v1/auth/request-password-reset", json={"email": email}).json()["token"]
    second = client.post("/api/v1/auth/request-password-reset", json={"email": email}).json()["token"]
    new_password = "A-Different-Strong-Password-789!"

    stale = client.post("/api/v1/auth/reset-password", json={
        "token": first, "new_password": new_password,
    })
    assert stale.status_code == 400

    current = client.post("/api/v1/auth/reset-password", json={
        "token": second, "new_password": new_password,
    })
    assert current.status_code == 200
    assert login(client, email, new_password)


def test_password_inputs_respect_bcrypt_utf8_byte_limit(client):
    too_long = "न" * 25  # 75 UTF-8 bytes
    response = client.post("/api/v1/auth/register", json={
        "name": "Unicode Password", "email": "unicode-password@example.com",
        "password": too_long,
    })
    assert response.status_code == 422


def test_deactivated_account_does_not_receive_password_reset_token(client):
    email, password = register(client, "disabled-reset")
    token = login(client, email, password)
    user_id = client.get("/api/v1/auth/me", headers=auth(token)).json()["id"]
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    deactivated = client.patch(
        f"/api/v1/admin/staff/{user_id}",
        headers=auth(admin_token),
        json={"is_active": False},
    )
    # Client accounts are intentionally not manageable through the staff route.
    assert deactivated.status_code == 404

    with TestSession() as db:
        account = db.get(User, user_id)
        account.is_active = False
        db.commit()

    response = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    assert response.status_code == 200
    assert "token" not in response.json()


def test_production_password_reset_does_not_issue_token_without_email_transport(client, monkeypatch):
    email, _ = register(client, "reset-no-mail")
    monkeypatch.setattr(settings, "dev_auth_tokens", False)
    monkeypatch.setattr("app.api.auth_ext.email_is_configured", lambda: False)

    response = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    assert response.status_code == 200
    assert "token" not in response.json()
    assert "email delivery is configured" in response.json()["message"]

    with TestSession() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert db.scalar(select(AuthToken.id).where(
            AuthToken.user_id == user.id, AuthToken.purpose == "reset"
        )) is None


def test_production_password_reset_sends_link_without_returning_token(client, monkeypatch):
    email, _ = register(client, "reset-mail")
    monkeypatch.setattr(settings, "dev_auth_tokens", False)
    monkeypatch.setattr(settings, "public_app_url", "https://portal.example.test")
    monkeypatch.setattr("app.api.auth_ext.email_is_configured", lambda: True)
    sent = []
    monkeypatch.setattr(
        "app.api.auth_ext.send_transactional_email",
        lambda recipient, subject, text_body, html_body: sent.append((recipient, subject, text_body, html_body)),
    )

    response = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    assert response.status_code == 200
    assert "token" not in response.json()
    assert len(sent) == 1
    assert sent[0][0] == email and sent[0][1] == "Reset your password"
    assert "https://portal.example.test/reset-password#token=" in sent[0][2]


def test_failed_password_reset_delivery_invalidates_issued_token(client, monkeypatch):
    email, _ = register(client, "reset-mail-fail")
    monkeypatch.setattr(settings, "dev_auth_tokens", False)
    monkeypatch.setattr("app.api.auth_ext.email_is_configured", lambda: True)
    monkeypatch.setattr(
        "app.api.auth_ext.send_transactional_email",
        lambda *args: (_ for _ in ()).throw(EmailDeliveryError("delivery failed")),
    )

    response = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    assert response.status_code == 200 and "token" not in response.json()
    with TestSession() as db:
        user = db.scalar(select(User).where(User.email == email))
        token = db.scalar(select(AuthToken).where(
            AuthToken.user_id == user.id, AuthToken.purpose == "reset"
        ))
        assert token is not None and token.used_at is not None


def test_production_email_verification_requires_transport_and_sends_link(client, monkeypatch):
    email, password = register(client, "verify-mail")
    token = login(client, email, password)
    monkeypatch.setattr(settings, "dev_auth_tokens", False)
    monkeypatch.setattr(settings, "public_app_url", "https://portal.example.test")
    monkeypatch.setattr("app.api.auth_ext.email_is_configured", lambda: False)
    unavailable = client.post("/api/v1/auth/request-email-verification", headers=auth(token))
    assert unavailable.status_code == 503

    sent = []
    monkeypatch.setattr("app.api.auth_ext.email_is_configured", lambda: True)
    monkeypatch.setattr(
        "app.api.auth_ext.send_transactional_email",
        lambda recipient, subject, text_body, html_body: sent.append((recipient, subject, text_body, html_body)),
    )
    issued = client.post("/api/v1/auth/request-email-verification", headers=auth(token))
    assert issued.status_code == 200 and "token" not in issued.json()
    assert len(sent) == 1 and sent[0][1] == "Verify your email address"
    assert "https://portal.example.test/verify-email#token=" in sent[0][2]


def test_failed_verification_delivery_invalidates_token(client, monkeypatch):
    email, password = register(client, "verify-mail-fail")
    token = login(client, email, password)
    user_id = client.get("/api/v1/auth/me", headers=auth(token)).json()["id"]
    monkeypatch.setattr(settings, "dev_auth_tokens", False)
    monkeypatch.setattr("app.api.auth_ext.email_is_configured", lambda: True)
    monkeypatch.setattr(
        "app.api.auth_ext.send_transactional_email",
        lambda *args: (_ for _ in ()).throw(EmailDeliveryError("delivery failed")),
    )

    response = client.post("/api/v1/auth/request-email-verification", headers=auth(token))
    assert response.status_code == 503
    with TestSession() as db:
        issued = db.scalar(select(AuthToken).where(
            AuthToken.user_id == user_id, AuthToken.purpose == "verify"
        ))
        assert issued is not None and issued.used_at is not None