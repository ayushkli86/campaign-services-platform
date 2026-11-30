"""Phase 4: one engine assigns IDs, classifies services and routes queues."""

from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app import request_engine
from app.models import ServiceCategory, ServiceRequest
from app.request_engine import classify, new_request_id, queue_label
from conftest import TestSession, auth, login, make_user, register


def _submit(client, token, service_type, title="Engine test request"):
    response = client.post(
        "/api/v1/client/requests",
        headers=auth(token),
        json={"service_type": service_type, "title": title,
              "description": "Please review these requirements.", "request_data": {"video_type": "promo"}},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_request_id_generator_retries_on_collision(monkeypatch):
    user_id, _, _ = make_user("client")
    values = iter(["collision", "collision", "unique"])
    monkeypatch.setattr(request_engine, "new_id", lambda: SimpleNamespace(hex=next(values)))

    with TestSession() as db:
        first = new_request_id(db, "video_editing")
        db.add(ServiceRequest(public_id=first, client_id=user_id, service_type="video_editing",
                              title="First", description=""))
        db.flush()
        second = new_request_id(db, "video_editing")
        assert (first, second) == ("REQ-COLLISION", "REQ-UNIQUE")
        db.rollback()


def test_submissions_receive_distinct_ids(client):
    email, password = register(client, "engineids")
    token = login(client, email, password)
    ids = [_submit(client, token, "video_editing", f"Request {index}")["public_id"] for index in range(12)]
    assert len(set(ids)) == 12
    assert all(value.startswith("REQ-") for value in ids)


def test_classification_rejects_unknown_and_inactive_services():
    with TestSession() as db:
        db.add(ServiceCategory(type="paused_service", queue_key="design", name="Paused service",
                               description="", is_active=False, sort_order=11))
        db.commit()

    with TestSession() as db:
        for service_type in ("missing_service", "paused_service"):
            with pytest.raises(HTTPException) as raised:
                classify(db, service_type)
            assert raised.value.status_code == 400
            assert raised.value.detail == "Unknown or inactive service"


def test_new_catalog_service_is_classified_and_routed_from_its_queue_key(client):
    with TestSession() as db:
        db.add(ServiceCategory(type="new_design_service", queue_key="design", name="New design service",
                               description="", is_active=True, sort_order=12))
        db.commit()

    email, password = register(client, "engineroute")
    token = login(client, email, password)
    created = _submit(client, token, "new_design_service")
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    row = next(item for item in client.get("/api/v1/admin/workflows", headers=auth(admin_token)).json()
               if item["id"] == created["id"])
    assert row["queue_key"] == "design"
    assert row["queue"] == "Design Queue"

    with TestSession() as db:
        request = db.get(ServiceRequest, created["id"])
        assert request.request_data["queue_key"] == "design"
        assert request.request_data["routed_queue"] == "Design Queue"
        assert request.request_data["video_type"] == "promo"


def test_sms_request_is_routed_to_sms_queue_without_sending(client):
    email, password = register(client, "enginesms")
    token = login(client, email, password)
    submitted = client.post(
        "/api/v1/client/sms-requests",
        headers=auth(token),
        json={"title": "Review only", "description": "Prepare a campaign",
              "message_text": "Hello", "recipients": ["9841234567"]},
    )
    assert submitted.status_code == 200, submitted.text
    public_id = submitted.json()["public_id"]
    assert public_id.startswith("SMS-")

    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    row = next(item for item in client.get("/api/v1/admin/workflows", headers=auth(admin_token)).json()
               if item["id"] == submitted.json()["request_id"])
    assert row["queue_key"] == "sms"
    assert row["queue"] == queue_label("sms") == "SMS Queue"


def test_legacy_service_types_route_to_their_current_queue(client):
    email, password = register(client, "enginelegacy")
    token = login(client, email, password)
    created = _submit(client, token, "advertising")
    with TestSession() as db:
        request = db.get(ServiceRequest, created["id"])
        assert request.request_data["queue_key"] == "social_media"
        assert request.request_data["routed_queue"] == "Social Media Queue"
