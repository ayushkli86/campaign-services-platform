import pytest

from conftest import TestSession, auth, login, make_user, register
from app.models import Message, SystemSetting


class FakeProvider:
    calls = []
    fail = False

    def __init__(self, *args, **kwargs):
        pass

    async def send(self, recipients, message_text):
        FakeProvider.calls.append((list(recipients), message_text))
        if FakeProvider.fail:
            raise RuntimeError("simulated ambiguous network timeout")
        return {"provider_id": "PROVIDER-123", "accepted": len(recipients)}

    async def credits(self):
        return {"balance": 500}


@pytest.fixture
def campaign(client, monkeypatch):
    monkeypatch.setattr("app.main.AakashSMS", FakeProvider)
    FakeProvider.calls = []
    FakeProvider.fail = False

    email, password = register(client, "smsclient")
    client_token = login(client, email, password)
    submitted = client.post("/api/v1/client/sms-requests", headers=auth(client_token), json={
        "title": "Announcement campaign",
        "description": "Only prepare this campaign.",
        "message_text": "Hello from the test suite",
        "recipients": ["9841234567", "9851234567"],
    })
    assert submitted.status_code == 200, submitted.text

    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    queue = client.get("/api/v1/admin/sms-queue", headers=auth(admin_token)).json()
    # The test database is shared across tests; match on this submission only.
    campaign_id = next(c["id"] for c in reversed(queue)
                       if c["request_id"] == submitted.json()["request_id"])
    return {
        "client_token": client_token,
        "admin_token": admin_token,
        "id": campaign_id,
        "submitted": submitted.json(),
    }


def test_client_submission_never_calls_provider(campaign):
    assert FakeProvider.calls == []
    assert campaign["submitted"]["status"] == "awaiting_review"
    assert "No SMS has been sent" in campaign["submitted"]["message"]


def test_single_number_test_sms_is_separate_and_admin_only(client, campaign, monkeypatch):
    monkeypatch.setattr("app.aakashsms.AakashSMS.from_db", lambda db: FakeProvider())
    FakeProvider.calls = []
    response = client.post("/api/v1/admin/sms/test", headers=auth(campaign["admin_token"]), json={
        "recipient": "9841234567", "message_text": "Test message",
    })
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "submitted"
    assert FakeProvider.calls == [(["9779841234567"], "Test message")]

    # A client cannot use the administrative test-send endpoint.
    forbidden = client.post("/api/v1/admin/sms/test", headers=auth(campaign["client_token"]), json={
        "recipient": "9841234567", "message_text": "Not allowed",
    })
    assert forbidden.status_code == 403
    assert len(FakeProvider.calls) == 1


def test_single_number_test_sms_rejects_invalid_number(client, campaign, monkeypatch):
    monkeypatch.setattr("app.aakashsms.AakashSMS.from_db", lambda db: FakeProvider())
    FakeProvider.calls = []
    response = client.post("/api/v1/admin/sms/test", headers=auth(campaign["admin_token"]), json={
        "recipient": "not-a-number", "message_text": "Test message",
    })
    assert response.status_code == 400
    assert FakeProvider.calls == []


def test_approval_does_not_send_and_execution_requires_admin(client, campaign):
    approved = client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
                           headers=auth(campaign["admin_token"]))
    assert approved.status_code == 200, approved.text
    assert "Sending has not started" in approved.json()["message"]
    assert FakeProvider.calls == []

    manager_email, manager_password = make_user("manager")[1:]
    manager_token = login(client, manager_email, manager_password)
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                       headers=auth(manager_token)).status_code == 403
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                       headers=auth(campaign["client_token"])).status_code == 403
    assert FakeProvider.calls == []


def test_explicit_admin_execution_is_single_and_not_delivery_confirmation(client, campaign):
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
                       headers=auth(campaign["admin_token"])).status_code == 200
    executed = client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                           headers=auth(campaign["admin_token"]))
    assert executed.status_code == 200, executed.text
    assert executed.json()["status"] == "submitted"
    assert len(FakeProvider.calls) == 1

    duplicate = client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                            headers=auth(campaign["admin_token"]))
    assert duplicate.status_code == 409
    assert len(FakeProvider.calls) == 1

    queue = client.get("/api/v1/admin/sms-queue", headers=auth(campaign["admin_token"])).json()
    assert next(c for c in queue if c["id"] == campaign["id"])["status"] == "submitted"
    actions = {a["action"] for a in client.get("/api/v1/admin/audit-logs",
                                               headers=auth(campaign["admin_token"])).json()}
    assert "sms_submitted" in actions and "delivery_confirmed" not in actions


def test_ambiguous_submission_is_not_retried_until_reconciled(client, campaign):
    FakeProvider.fail = True
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
                       headers=auth(campaign["admin_token"])).status_code == 200
    executed = client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                           headers=auth(campaign["admin_token"]))
    assert executed.status_code == 502
    assert len(FakeProvider.calls) == 1

    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                       headers=auth(campaign["admin_token"])).status_code == 409
    assert len(FakeProvider.calls) == 1

    queue = client.get("/api/v1/admin/sms-queue", headers=auth(campaign["admin_token"])).json()
    assert next(c for c in queue if c["id"] == campaign["id"])["status"] == "unknown"

    reconciled = client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
                             headers=auth(campaign["admin_token"]),
                             json={"results": [
                                 {"recipient": "9841234567", "status": "delivery_confirmed",
                                  "provider_id": "P-1", "error": ""},
                                 {"recipient": "9851234567", "status": "delivery_failed",
                                  "provider_id": "", "error": "invalid number"},
                             ], "status": "partially_delivered"})
    assert reconciled.status_code == 200, reconciled.text
    assert reconciled.json()["recipients_updated"] == 2
    assert len(FakeProvider.calls) == 1

    recipients = client.get(f"/api/v1/admin/sms-campaigns/{campaign['id']}/recipients",
                            headers=auth(campaign["admin_token"])).json()
    assert {r["status"] for r in recipients} == {"delivery_confirmed", "delivery_failed"}


def test_recipient_validation_segments_duplicates_and_encoding(client, campaign):
    result = client.post("/api/v1/client/sms/validate", headers=auth(campaign["client_token"]), json={
        "recipients": ["9841234567", "9851234567", "9841234567", "not-a-number"],
        "message_text": "नमस्ते",
    })
    assert result.status_code == 200, result.text
    body = result.json()
    assert body["valid_count"] == 2 and body["duplicate_count"] == 1 and body["invalid_count"] == 1
    assert body["encoding"] == "unicode" and body["segments"] == 1
    assert body["estimated_credits"] == 2

    # A valid shape is still rejected while the campaign is awaiting review.
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
                       headers=auth(campaign["admin_token"]),
                       json={"results": [{"recipient": "9841234567",
                                          "status": "delivery_confirmed"}],
                             "status": "delivery_confirmed"}).status_code == 409


def _make_campaign_ambiguous(client, campaign):
    FakeProvider.fail = True
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
                       headers=auth(campaign["admin_token"])).status_code == 200
    assert client.post(f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
                       headers=auth(campaign["admin_token"])).status_code == 502


def test_reconciliation_rejects_invalid_delivery_status(client, campaign):
    _make_campaign_ambiguous(client, campaign)
    response = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
        headers=auth(campaign["admin_token"]),
        json={"results": [{"recipient": "9841234567", "status": "sent_and_paid"}],
              "status": "delivery_confirmed"},
    )
    assert response.status_code == 422


def test_reconciliation_rejects_recipient_outside_campaign(client, campaign):
    _make_campaign_ambiguous(client, campaign)
    response = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
        headers=auth(campaign["admin_token"]),
        json={"results": [{"recipient": "9861234567", "status": "delivery_confirmed"}],
              "status": "delivery_confirmed"},
    )
    assert response.status_code == 400
    assert "outside this campaign" in response.json()["detail"]


def test_reconciliation_rejects_duplicate_recipient_and_unknown_fields(client, campaign):
    _make_campaign_ambiguous(client, campaign)
    duplicate = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
        headers=auth(campaign["admin_token"]),
        json={"results": [
            {"recipient": "9841234567", "status": "delivery_confirmed"},
            {"recipient": "9841234567", "status": "delivery_failed"},
        ], "status": "partially_delivered"},
    )
    assert duplicate.status_code == 400

    extra = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
        headers=auth(campaign["admin_token"]),
        json={"results": [{"recipient": "9841234567", "status": "delivery_confirmed",
                            "admin": True}], "status": "delivery_confirmed"},
    )
    assert extra.status_code == 422


def test_reconciliation_campaign_status_must_match_recipient_outcomes(client, campaign):
    _make_campaign_ambiguous(client, campaign)
    response = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/reconcile",
        headers=auth(campaign["admin_token"]),
        json={"results": [
            {"recipient": "9841234567", "status": "delivery_confirmed"},
            {"recipient": "9851234567", "status": "delivery_confirmed"},
        ], "status": "delivery_failed"},
    )
    assert response.status_code == 400
    assert "must match recipient outcomes" in response.json()["detail"]


def test_pause_and_cancel_are_rejected_after_provider_submission(client, campaign):
    assert client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
        headers=auth(campaign["admin_token"]),
    ).status_code == 200
    sent = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
        headers=auth(campaign["admin_token"]),
    )
    assert sent.status_code == 200

    pause = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/pause",
        headers=auth(campaign["admin_token"]),
    )
    cancel = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/cancel",
        headers=auth(campaign["admin_token"]),
    )
    assert pause.status_code == 409
    assert cancel.status_code == 409
    assert FakeProvider.calls and len(FakeProvider.calls) == 1


def test_ambiguous_campaign_cannot_be_cancelled_as_if_unsent(client, campaign):
    _make_campaign_ambiguous(client, campaign)
    response = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/cancel",
        headers=auth(campaign["admin_token"]),
    )
    assert response.status_code == 409


def test_approved_unsent_campaign_can_be_paused_then_cancelled(client, campaign):
    assert client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
        headers=auth(campaign["admin_token"]),
    ).status_code == 200
    paused = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/pause",
        headers=auth(campaign["admin_token"]),
    )
    assert paused.status_code == 200
    cancelled = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/cancel",
        headers=auth(campaign["admin_token"]),
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert FakeProvider.calls == []


def test_post_provider_notification_failure_persists_unknown_state(client, campaign, monkeypatch):
    approved = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/approve",
        headers=auth(campaign["admin_token"]),
    )
    assert approved.status_code == 200

    def fail_notification(*args, **kwargs):
        raise RuntimeError("notification storage failure")

    monkeypatch.setattr("app.main.notify", fail_notification)
    response = client.post(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/execute",
        headers=auth(campaign["admin_token"]),
    )
    assert response.status_code == 502
    assert len(FakeProvider.calls) == 1

    queue = client.get("/api/v1/admin/sms-queue", headers=auth(campaign["admin_token"])).json()
    assert next(row for row in queue if row["id"] == campaign["id"])["status"] == "unknown"
    recipients = client.get(
        f"/api/v1/admin/sms-campaigns/{campaign['id']}/recipients",
        headers=auth(campaign["admin_token"]),
    ).json()
    assert {row["status"] for row in recipients} == {"unknown"}



def test_sms_gateway_update_is_atomic_and_never_returns_token(client, monkeypatch):
    import app.api.sms_ext as sms_ext

    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    with TestSession() as db:
        db.query(SystemSetting).filter(SystemSetting.key.like("sms_gateway_%")).delete(synchronize_session=False)
        db.commit()
    original_record = sms_ext.record

    def fail_audit(*args, **kwargs):
        raise RuntimeError("simulated audit failure")

    monkeypatch.setattr(sms_ext, "record", fail_audit)
    with pytest.raises(RuntimeError, match="simulated audit failure"):
        client.patch(
            "/api/v1/admin/sms-gateway",
            headers=auth(admin_token),
            json={"protocol": "https", "ip": "sms.example.com", "port": "443", "token": "gateway-secret"},
        )

    with TestSession() as db:
        assert db.query(SystemSetting).filter(SystemSetting.key.like("sms_gateway_%")).count() == 0

    monkeypatch.setattr(sms_ext, "record", original_record)
    updated = client.patch(
        "/api/v1/admin/sms-gateway",
        headers=auth(admin_token),
        json={"protocol": "https", "ip": "sms.example.com", "port": "443", "token": "gateway-secret"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["token_configured"] is True
    assert "gateway-secret" not in updated.text

    with TestSession() as db:
        token = db.query(SystemSetting).filter_by(key="sms_gateway_token").one()
        assert token.value == "gateway-secret"
        db.query(SystemSetting).filter(SystemSetting.key.like("sms_gateway_%")).delete(synchronize_session=False)
        db.commit()


def test_sms_gateway_rejects_invalid_ports_urls_and_unknown_fields(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    headers = auth(admin_token)

    invalid_port = client.patch(
        "/api/v1/admin/sms-gateway", headers=headers,
        json={"ip": "sms.example.com", "port": "70000"},
    )
    assert invalid_port.status_code == 400

    invalid_url = client.patch(
        "/api/v1/admin/sms-gateway", headers=headers,
        json={"ip": "https://sms.example.com/internal/path"},
    )
    assert invalid_url.status_code == 400

    unknown = client.patch(
        "/api/v1/admin/sms-gateway", headers=headers,
        json={"ip": "sms.example.com", "enabled": True},
    )
    assert unknown.status_code == 422



def test_client_sms_recipients_do_not_expose_provider_metadata(client, campaign):
    with TestSession() as db:
        message = db.query(Message).filter_by(campaign_id=campaign["id"]).first()
        message.provider_id = "internal-provider-reference"
        message.error = "raw provider diagnostic details"
        message.status = "delivery_failed"
        db.commit()

    response = client.get(
        f"/api/v1/client/sms/campaigns/{campaign['id']}/recipients",
        headers=auth(campaign["client_token"]),
    )
    assert response.status_code == 200, response.text
    assert response.json()[0]["status"] == "delivery_failed"
    assert "provider_id" not in response.json()[0]
    assert "error" not in response.json()[0]
    assert "internal-provider-reference" not in response.text
    assert "raw provider diagnostic details" not in response.text


def test_sms_recipient_lists_are_bounded_and_paginated(client, campaign):
    first = client.get(
        f"/api/v1/client/sms/campaigns/{campaign['id']}/recipients?limit=1",
        headers=auth(campaign["client_token"]),
    )
    second = client.get(
        f"/api/v1/client/sms/campaigns/{campaign['id']}/recipients?skip=1&limit=1",
        headers=auth(campaign["client_token"]),
    )
    assert first.status_code == second.status_code == 200
    assert len(first.json()) == len(second.json()) == 1
    assert first.json()[0]["id"] != second.json()[0]["id"]

    oversized = client.get(
        f"/api/v1/client/sms/campaigns/{campaign['id']}/recipients?limit=501",
        headers=auth(campaign["client_token"]),
    )
    assert oversized.status_code == 422


def test_sms_gateway_builds_valid_url_for_unbracketed_ipv6_host(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    response = client.patch(
        "/api/v1/admin/sms-gateway",
        headers=auth(admin_token),
        json={"protocol": "https", "ip": "2001:db8::10", "port": "8443"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["base_url"] == "https://[2001:db8::10]:8443"

    with TestSession() as db:
        db.query(SystemSetting).filter(SystemSetting.key.like("sms_gateway_%")).delete(synchronize_session=False)
        db.commit()


def test_sms_gateway_rejects_malformed_url_and_control_characters(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    headers = auth(admin_token)

    malformed = client.patch(
        "/api/v1/admin/sms-gateway", headers=headers,
        json={"ip": "https://[not-an-ip"},
    )
    assert malformed.status_code == 400
    assert "malformed" in malformed.json()["detail"]

    control_token = client.patch(
        "/api/v1/admin/sms-gateway", headers=headers,
        json={"token": "bad-token" + chr(127) + "value"},
    )
    assert control_token.status_code == 400
    assert "control characters" in control_token.json()["detail"]
