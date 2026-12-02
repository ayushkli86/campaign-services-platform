"""API tests for CSV/XLSX recipient import and batch photo upload."""

import io

from openpyxl import Workbook

from conftest import auth, login, make_user, register
from app.models import SMSCampaign


def _csv_upload(client, url, token, text, filename="recipients.csv"):
    return client.post(
        url,
        headers=auth(token),
        files={"upload": (filename, text.encode(), "text/csv")},
    )


def _submit_sms(client, token, recipients):
    return client.post("/api/v1/client/sms-requests", headers=auth(token), json={
        "title": "Imported audience",
        "description": "Prepared from an uploaded list.",
        "message_text": "Hello from the platform",
        "recipients": recipients,
    })


def _campaign_id_for(client, admin_token, request_id):
    queue = client.get("/api/v1/admin/sms-queue", headers=auth(admin_token)).json()
    return next(c["id"] for c in reversed(queue) if c["request_id"] == request_id)


def test_client_can_import_csv_without_creating_a_campaign(client):
    email, password = register(client, "importclient")
    token = login(client, email, password)

    response = _csv_upload(
        client, "/api/v1/client/sms/import", token,
        "name,phone\nRam,9841234567\nSita,+977 981-234-5678\nBad,123\n",
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["recipients"] == ["9779841234567", "9779812345678"]
    assert result["invalid_count"] == 1
    assert result["accepted_count"] == 2
    assert client.get("/api/v1/client/requests", headers=auth(token)).json() == []


def test_client_can_import_excel_recipients(client):
    email, password = register(client, "excelclient")
    token = login(client, email, password)
    workbook = Workbook()
    workbook.active.append(["Name", "Contact Number"])
    workbook.active.append(["Ram", 9841234567])  # numeric cell, not a string
    buffer = io.BytesIO()
    workbook.save(buffer)

    response = client.post(
        "/api/v1/client/sms/import", headers=auth(token),
        files={"upload": ("people.xlsx", buffer.getvalue(),
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert response.status_code == 200, response.text
    assert response.json()["recipients"] == ["9779841234567"]


def test_client_import_rejects_unsupported_file(client):
    email, password = register(client, "badimport")
    token = login(client, email, password)
    response = client.post(
        "/api/v1/client/sms/import", headers=auth(token),
        files={"upload": ("list.pdf", b"%PDF-1.4", "application/pdf")},
    )
    assert response.status_code == 200
    assert response.json()["error"]


def test_admin_can_append_imported_recipients_to_unsent_campaign(client):
    email, password = register(client, "importowner")
    client_token = login(client, email, password)
    submitted = _submit_sms(client, client_token, ["9841234567"])
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    campaign_id = _campaign_id_for(client, admin_token, submitted.json()["request_id"])

    response = _csv_upload(
        client, f"/api/v1/admin/sms-campaigns/{campaign_id}/import", admin_token,
        "phone\n9812345678\n9841234567\n",
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["added"] == 1
    assert result["recipient_count"] == 2
    assert result["status"] == "awaiting_review"
    assert "No SMS has been sent" in result["note"]

    from conftest import TestSession
    with TestSession() as db:
        campaign = db.get(SMSCampaign, campaign_id)
        assert campaign.recipients == ["9779841234567", "9779812345678"]
        assert campaign.status == "awaiting_review"


def test_import_is_rejected_after_submission_started(client):
    email, password = register(client, "lockedowner")
    client_token = login(client, email, password)
    submitted = _submit_sms(client, client_token, ["9841234567"])
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    campaign_id = _campaign_id_for(client, admin_token, submitted.json()["request_id"])

    from conftest import TestSession
    with TestSession() as db:
        campaign = db.get(SMSCampaign, campaign_id)
        campaign.status = "submitted"
        db.commit()

    response = _csv_upload(
        client, f"/api/v1/admin/sms-campaigns/{campaign_id}/import", admin_token,
        "phone\n9812345678\n",
    )
    assert response.status_code == 409


def test_bulk_photo_upload_versions_and_isolation(client):
    email, password = register(client, "photoowner")
    token = login(client, email, password)
    created = client.post("/api/v1/client/requests", headers=auth(token), json={
        "service_type": "photo_editing",
        "title": "Wedding photo editing",
        "description": "Please colour-correct and retouch these photos.",
        "request_data": {"photo_count": 2},
    })
    assert created.status_code == 200, created.text
    request_id = created.json()["id"]

    response = client.post(
        f"/api/v1/client/files/bulk?request_id={request_id}", headers=auth(token),
        files=[
            ("uploads", ("one.jpg", b"first-image", "image/jpeg")),
            ("uploads", ("two.png", b"second-image", "image/png")),
        ],
    )
    assert response.status_code == 201, response.text
    files = response.json()
    assert [f["version"] for f in files] == [1, 2]
    assert all("storage_name" not in f for f in files)

    other_email, other_password = register(client, "photostranger")
    other_token = login(client, other_email, other_password)
    denied = client.post(
        f"/api/v1/client/files/bulk?request_id={request_id}", headers=auth(other_token),
        files=[("uploads", ("x.jpg", b"x", "image/jpeg"))],
    )
    assert denied.status_code == 404


def test_paused_campaign_with_submitted_recipients_rejects_import(client):
    email, password = register(client, "paused-import-owner")
    client_token = login(client, email, password)
    submitted = _submit_sms(client, client_token, ["9841234567"])
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    campaign_id = _campaign_id_for(client, admin_token, submitted.json()["request_id"])

    from conftest import TestSession
    from app.models import Message
    with TestSession() as db:
        campaign = db.get(SMSCampaign, campaign_id)
        campaign.status = "paused"
        recipient = db.query(Message).filter_by(campaign_id=campaign_id).first()
        recipient.status = "submitted"
        db.commit()

    response = _csv_upload(
        client, f"/api/v1/admin/sms-campaigns/{campaign_id}/import", admin_token,
        "phone\\n9812345678\\n",
    )
    assert response.status_code == 409
    assert "submitted or uncertain" in response.json()["detail"]
