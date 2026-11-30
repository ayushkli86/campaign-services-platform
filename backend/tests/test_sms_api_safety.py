import pytest

from conftest import auth, login, make_user, register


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
