"""Phase 2: client portal selects services from the central catalog."""

from sqlalchemy import select

from conftest import TestSession, auth, login, make_user, register
from app.models import ServiceCategory, ServiceRequest


def test_public_services_expose_queue_keys(client):
    response = client.get("/api/v1/public/services")
    assert response.status_code == 200, response.text
    rows = {row["type"]: row for row in response.json()}
    assert rows["bulk_sms"]["queue_key"] == "sms"
    assert rows["video_editing"]["queue_key"] == "video"
    assert rows["graphic_design"]["queue_key"] == "design"
    assert all(set(row) == {"type", "name", "description", "queue_key"} for row in rows.values())


def test_admin_can_set_and_change_a_category_queue_key(client):
    _, email, password = make_user("admin")
    token = login(client, email, password)
    payload = {
        "type": "future_service",
        "name": "Future service",
        "description": "A new routed service.",
        "is_active": True,
        "sort_order": 7,
        "queue_key": "custom",
    }
    created = client.post("/api/v1/admin/categories", json=payload, headers=auth(token))
    assert created.status_code == 201, created.text
    assert created.json()["queue_key"] == "custom"

    payload["queue_key"] = "design"
    updated = client.patch(
        f"/api/v1/admin/categories/{created.json()['id']}", json=payload, headers=auth(token)
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["queue_key"] == "design"


def test_new_catalog_service_accepts_requests_without_code_changes(client):
    import uuid

    service_type = "new_service_" + uuid.uuid4().hex[:8]
    with TestSession() as db:
        db.add(ServiceCategory(type=service_type, queue_key="custom", name="New service",
                               description="", is_active=True, sort_order=9))
        db.commit()

    email, password = register(client)
    response = client.post(
        "/api/v1/client/requests",
        json={"service_type": service_type, "title": "A new kind of work",
              "description": "Details for the new service.", "request_data": {}},
        headers=auth(login(client, email, password)),
    )
    assert response.status_code == 200, response.text
    assert response.json()["public_id"].startswith("REQ-")

    with TestSession() as db:
        row = db.scalar(select(ServiceRequest).where(ServiceRequest.public_id == response.json()["public_id"]))
        assert row.request_data["routed_queue"] == "Custom services queue"
