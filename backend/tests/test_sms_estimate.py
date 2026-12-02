"""SMS estimates: counting, configurable NPR cost, timing and submission snapshot."""

import re

import pytest

from conftest import auth, login, make_user, register


SMS_SETTING_VALUES = {
    "sms_rate_npr": "2",
    "sms_service_fee_npr": "50",
    "sms_tax_percent": "10",
    "sms_send_rate_per_minute": "60",
}


@pytest.fixture
def admin_token(client):
    email, password = make_user("admin")[1:]
    return login(client, email, password)


@pytest.fixture
def sms_settings(client, admin_token):
    original = client.get("/api/v1/admin/settings", headers=auth(admin_token)).json()
    items = [{"key": key, "value": value} for key, value in SMS_SETTING_VALUES.items()]
    updated = client.patch("/api/v1/admin/settings", headers=auth(admin_token), json=items)
    assert updated.status_code == 200, updated.text
    yield admin_token
    rollback = [{"key": key, "value": original.get(key, "")} for key in SMS_SETTING_VALUES]
    client.patch("/api/v1/admin/settings", headers=auth(admin_token), json=rollback)


def _client_token(client):
    email, password = register(client, "smsestimate")
    return login(client, email, password)


def _validate(client, token, text, recipients):
    response = client.post("/api/v1/client/sms/validate", headers=auth(token), json={
        "message_text": text, "recipients": recipients,
    })
    assert response.status_code == 200, response.text
    return response.json()


def test_validate_counts_nepali_words_units_money_and_timing(client, sms_settings):
    token = _client_token(client)
    text = "नमस्ते विश्व काठमाडौं"
    body = _validate(client, token, text, ["9841234567", "9851234567", "9841234567", "bad"])

    assert body["valid_count"] == 2
    assert body["duplicate_count"] == 1
    assert body["invalid_count"] == 1
    assert body["encoding"] == "unicode"
    assert body["words"] == len(text.split())
    assert body["nepali_words"] == sum(
        1 for word in text.split() if re.search(r"[\u0900-\u097f]", word)
    )
    assert body["letters"] == sum(1 for char in text if char.isalpha())
    assert body["characters"] == len(text)
    assert body["units"] == len(text)
    assert body["single_sms_units"] == 70
    assert body["consecutive_sms_units"] == 67
    assert body["segments"] == 1 and body["credits_per_recipient"] == 1
    assert body["estimated_credits"] == 2

    assert body["rate_npr"] == 2 and body["service_fee_npr"] == 50
    assert body["tax_percent"] == 10
    assert body["subtotal_npr"] == 4
    assert body["tax_npr"] == round(4 * 10 / 100)
    assert body["total_npr"] == 4 + 50 + body["tax_npr"]
    assert body["currency"] == "NPR"

    assert body["send_rate_per_minute"] == 60
    assert body["seconds_per_sms"] == 1.0
    assert body["estimated_minutes"] == 0.03


def test_gsm7_estimate_reports_real_segment_limits(client, sms_settings):
    token = _client_token(client)
    text = "A" * 170
    body = _validate(client, token, text, ["9841234567"])

    assert body["encoding"] == "gsm7"
    assert body["units"] == 170
    assert body["single_sms_units"] == 160
    assert body["consecutive_sms_units"] == 153
    assert body["segments"] == 2
    assert body["credits_per_recipient"] == 2
    assert body["estimated_credits"] == 2
    assert body["nepali_words"] == 0


def test_submission_snapshot_is_visible_in_client_and_admin(client, sms_settings):
    token = _client_token(client)
    submitted = client.post("/api/v1/client/sms-requests", headers=auth(token), json={
        "title": "Estimated announcement",
        "description": "Check the stored estimate.",
        "message_text": "नमस्ते विश्व",
        "recipients": ["9841234567", "9851234567"],
        "requested_send_at": "2026-12-10T09:30",
    })
    assert submitted.status_code == 200, submitted.text
    result = submitted.json()
    assert result["estimate"]["total_npr"] > 0
    assert result["requested_send_at"] == "2026-12-10T09:30"

    detail = client.get(f"/api/v1/client/projects/{result['request_id']}", headers=auth(token)).json()
    snapshot = detail["request_data"]["sms_estimate"]
    assert snapshot["total_npr"] == result["estimate"]["total_npr"]
    assert detail["request_data"]["requested_send_at"] == "2026-12-10T09:30"

    queue = client.get("/api/v1/admin/sms-queue", headers=auth(sms_settings)).json()
    row = next(item for item in queue if item["request_id"] == result["request_id"])
    assert row["public_id"] == result["public_id"]
    assert row["estimate"]["total_npr"] == result["estimate"]["total_npr"]
    assert row["requested_send_at"] == "2026-12-10T09:30"


def test_super_admin_can_use_admin_endpoints(client, sms_settings, monkeypatch):
    """The seeded administrator uses super_admin; the queue must not hide it."""
    super_admin_email, super_admin_password = make_user("super_admin")[1:]
    super_admin_token = login(client, super_admin_email, super_admin_password)
    client_token = _client_token(client)
    submitted = client.post("/api/v1/client/sms-requests", headers=auth(client_token), json={
        "title": "Super admin estimate", "description": "",
        "message_text": "नमस्ते विश्व", "recipients": ["9841234567"],
    })
    assert submitted.status_code == 200, submitted.text

    queue = client.get("/api/v1/admin/sms-queue", headers=auth(super_admin_token))
    assert queue.status_code == 200, queue.text
    row = next(item for item in queue.json()
               if item["request_id"] == submitted.json()["request_id"])
    assert row["estimate"]["total_npr"] > 0

    # Do not call a live SMS provider from tests. Verify the role gate while
    # keeping the external integration deterministic and offline.
    async def fake_credits(self):
        return {"credits": 123}

    monkeypatch.setattr("app.main.AakashSMS.credits", fake_credits)

    # The admin pages load these alongside the SMS queue; a super_admin must
    # not be locked out of the operational endpoints in legacy main.py routes.
    for path in ("/api/v1/admin/aakashsms/credits", "/api/v1/admin/queues/bulk_sms",
                 "/api/v1/admin/audit-logs"):
        response = client.get(path, headers=auth(super_admin_token))
        assert response.status_code == 200, (path, response.text)


def test_sms_settings_reject_invalid_numbers(client, admin_token):
    for key, value in (("sms_rate_npr", "-1"), ("sms_send_rate_per_minute", "0"),
                       ("sms_tax_percent", "101")):
        denied = client.patch("/api/v1/admin/settings", headers=auth(admin_token),
                              json=[{"key": key, "value": value}])
        assert denied.status_code == 400, denied.text


def test_sms_validation_rejects_missing_fields_and_unknown_properties(client):
    email, password = register(client, "sms-schema")
    token = login(client, email, password)

    missing = client.post(
        "/api/v1/client/sms/validate", headers=auth(token),
        json={"message_text": "Hello"},
    )
    assert missing.status_code == 422

    unknown = client.post(
        "/api/v1/client/sms/validate", headers=auth(token),
        json={
            "message_text": "Hello",
            "recipients": ["9841234567"],
            "send_now": True,
        },
    )
    assert unknown.status_code == 422
