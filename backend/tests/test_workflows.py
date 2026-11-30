"""Client submissions route into operator queues without starting any work."""

from conftest import auth, login, make_user, register, TestSession
from app.models import ServiceRequest


def _create_request(client, token, service_type="video_editing"):
    result = client.post("/api/v1/client/requests", headers=auth(token), json={
        "service_type": service_type,
        "title": "Routing test request",
        "description": "Please review and prepare a quotation.",
        "request_data": {"video_type": "promo"},
    })
    assert result.status_code == 200, result.text
    return result.json()


def test_submission_routes_to_service_queue_and_notifies_operator(client):
    admin_id, admin_email, admin_password = make_user("admin")
    email, password = register(client, "routeowner")
    token = login(client, email, password)

    created = _create_request(client, token, "photo_editing")
    with TestSession() as db:
        request = db.get(ServiceRequest, created["id"])
        assert request.request_data["routed_queue"] == "Photo editing queue"
        assert request.request_data["video_type"] == "promo"

    admin_token = login(client, admin_email, admin_password)
    notices = client.get("/api/v1/admin/notifications", headers=auth(admin_token)).json()
    assert any(n["kind"] == "request" and created["public_id"] in n["body"] for n in notices)

    board = client.get("/api/v1/admin/workflows", headers=auth(admin_token))
    assert board.status_code == 200, board.text
    row = next(r for r in board.json() if r["id"] == created["id"])
    assert row["queue"] == "Photo editing queue"
    assert row["client"] == "Test User"
    assert row["assigned_to"] is None

    assert client.get("/api/v1/admin/workflows", headers=auth(token)).status_code in (403, 404)


def test_workflow_filters_and_staff_scope(client):
    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    owner_email, owner_password = register(client, "boardowner")
    owner_token = login(client, owner_email, owner_password)

    first = _create_request(client, owner_token, "video_editing")
    second = _create_request(client, owner_token, "graphic_design")

    all_rows = client.get("/api/v1/admin/workflows", headers=auth(admin_token)).json()
    assert {first["id"], second["id"]} <= {r["id"] for r in all_rows}

    filtered = client.get("/api/v1/admin/workflows", headers=auth(admin_token),
                          params={"service_type": "graphic_design"}).json()
    filtered_ids = {r["id"] for r in filtered}
    assert second["id"] in filtered_ids
    assert first["id"] not in filtered_ids
    assert all(r["service_type"] == "graphic_design" for r in filtered)

    staff_id, staff_email, staff_password = make_user("staff")
    with TestSession() as db:
        assigned = db.get(ServiceRequest, first["id"])
        assigned.assigned_to = staff_id
        db.commit()
    staff_token = login(client, staff_email, staff_password)
    staff_rows = client.get("/api/v1/admin/workflows", headers=auth(staff_token)).json()
    assert [r["id"] for r in staff_rows] == [first["id"]]


def test_every_standard_service_type_is_accepted_and_routed(client):
    email, password = register(client, "allservices")
    token = login(client, email, password)
    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)

    expected = {
        "video_editing": "Video editing queue",
        "social_media": "Social media queue",
        "advertising": "Advertising queue",
        "photo_editing": "Photo editing queue",
        "graphic_design": "Graphic design queue",
        "custom": "Custom services queue",
    }
    created_ids = {}
    for service_type in expected:
        created = _create_request(client, token, service_type)
        created_ids[service_type] = created["id"]

    rows = {row["id"]: row for row in client.get("/api/v1/admin/workflows", headers=auth(admin_token)).json()}
    for service_type, queue in expected.items():
        assert rows[created_ids[service_type]]["queue"] == queue


def test_sms_submission_routes_to_review_without_sending(client, monkeypatch):
    class FakeProvider:
        calls = []

        def __init__(self, *args, **kwargs):
            pass

        async def send(self, recipients, message_text):
            FakeProvider.calls.append((recipients, message_text))
            return {"provider_id": "PROVIDER-123", "accepted": len(recipients)}

        async def credits(self):
            return {"balance": 500}

    monkeypatch.setattr("app.main.AakashSMS", FakeProvider)
    FakeProvider.calls = []
    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "smsrouter")
    token = login(client, email, password)

    submitted = client.post("/api/v1/client/sms-requests", headers=auth(token), json={
        "title": "Review only", "description": "Prepare a campaign",
        "message_text": "Hello", "recipients": ["9841234567"],
    })
    assert submitted.status_code == 200, submitted.text

    row = next(r for r in client.get("/api/v1/admin/workflows", headers=auth(admin_token)).json()
               if r["id"] == submitted.json()["request_id"])
    assert row["queue"] == "Bulk SMS review queue"
    assert FakeProvider.calls == []
