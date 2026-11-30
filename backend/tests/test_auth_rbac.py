from conftest import TestSession, auth, expired_token, login, make_user, register, unique_email
from app.models import User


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


def test_email_verification_and_password_reset_flow(client):
    email, password = register(client, "verify")
    token = login(client, email, password)

    issued = client.post("/api/v1/auth/request-email-verification", headers=auth(token))
    assert issued.status_code == 200
    verify_token = issued.json()["token"]
    verified = client.post(f"/api/v1/auth/verify-email?token={verify_token}", headers=auth(token))
    assert verified.status_code == 200 and verified.json()["email_verified"] is True

    reset = client.post(f"/api/v1/auth/request-password-reset?email={email}")
    assert reset.status_code == 200
    reset_token = reset.json()["token"]
    new_password = "Another-Strong-Password-456!"
    changed = client.post(f"/api/v1/auth/reset-password?token={reset_token}&new_password={new_password}")
    assert changed.status_code == 200
    assert login(client, email, new_password)
    assert client.post(f"/api/v1/auth/reset-password?token={reset_token}&new_password={new_password}").status_code == 400
