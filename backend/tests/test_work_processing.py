"""Phase 6: role-guarded work processing on the central request record."""

from conftest import TestSession, auth, login, make_user, register, unique_email
from app.models import ServiceRequest


def _setup(client):
    email, password = register(client, "workphase")
    client_token = login(client, email, password)
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)

    staff_email = unique_email("phase_staff")
    created = client.post("/api/v1/admin/staff", headers=auth(admin_token), json={
        "name": "Phase Staff", "email": staff_email,
        "password": "A-Strong-Test-Password-123!", "role": "staff",
        "phone": "", "service_types": "graphic_design",
    })
    assert created.status_code == 201, created.text
    staff_id = created.json()["id"]
    staff_token = login(client, staff_email, "A-Strong-Test-Password-123!")

    submitted = client.post("/api/v1/client/requests", headers=auth(client_token), json={
        "service_type": "graphic_design", "title": "Work processing test",
        "description": "Please prepare two concepts.", "request_data": {},
    })
    assert submitted.status_code == 200, submitted.text
    request_id = submitted.json()["id"]
    assigned = client.post(f"/api/v1/admin/requests/{request_id}/assign",
                           headers=auth(admin_token), json={"staff_id": staff_id})
    assert assigned.status_code == 200, assigned.text
    return request_id, client_token, admin_token, staff_token, staff_id


def _status(client, token, request_id, value):
    return client.post(f"/api/v1/admin/requests/{request_id}/status",
                       headers=auth(token), json={"status": value})


def _stored(request_id):
    with TestSession() as db:
        return db.get(ServiceRequest, request_id).status


def test_status_changes_are_canonical_and_role_guarded(client):
    request_id, client_token, admin_token, staff_token, _ = _setup(client)

    changed = _status(client, staff_token, request_id, "in_progress")
    assert changed.status_code == 200, changed.text
    assert changed.json()["status"] == "working"
    assert _stored(request_id) == "working"

    assert _status(client, staff_token, request_id, "finished").status_code == 403
    assert _status(client, staff_token, request_id, "client_review").status_code == 403
    assert _status(client, client_token, request_id, "working").status_code in (403, 404)

    reviewed = _status(client, staff_token, request_id, "internal_review")
    assert reviewed.status_code == 200 and reviewed.json()["status"] == "internal_review"
    assert client.get(f"/api/v1/client/projects/{request_id}",
                      headers=auth(client_token)).json()["status"] == "internal_review"

    released = _status(client, admin_token, request_id, "client_review")
    assert released.status_code == 200 and released.json()["status"] == "client_review"


def test_terminal_stages_cannot_be_changed(client):
    request_id, _, admin_token, staff_token, _ = _setup(client)

    finished = _status(client, admin_token, request_id, "completed")
    assert finished.status_code == 200 and finished.json()["status"] == "finished"
    assert _stored(request_id) == "finished"

    for token in (staff_token, admin_token):
        blocked = _status(client, token, request_id, "working")
        assert blocked.status_code == 409, blocked.text


def test_admin_can_set_priority_and_deadline(client):
    request_id, client_token, admin_token, staff_token, _ = _setup(client)

    planned = client.post(f"/api/v1/admin/requests/{request_id}/plan",
                          headers=auth(admin_token),
                          json={"priority": "urgent", "deadline": "2026-12-15"})
    assert planned.status_code == 200, planned.text
    with TestSession() as db:
        row = db.get(ServiceRequest, request_id)
        assert row.priority == "urgent" and row.requested_deadline == "2026-12-15"

    detail = client.get(f"/api/v1/admin/projects/{request_id}", headers=auth(staff_token)).json()
    assert detail["priority"] == "urgent" and detail["deadline"] == "2026-12-15"
    denied = client.post(f"/api/v1/admin/requests/{request_id}/plan",
                         headers=auth(client_token), json={"priority": "low"})
    assert denied.status_code in (403, 404)


def test_revision_resolution_returns_to_working_without_finishing(client):
    request_id, client_token, admin_token, _, _ = _setup(client)

    revision = client.post(f"/api/v1/client/requests/{request_id}/revision",
                           headers=auth(client_token), json={"body": "Please use warmer colours."})
    assert revision.status_code == 201, revision.text
    assert _stored(request_id) == "revision_requested"

    resolved = client.post(f"/api/v1/admin/revisions/{revision.json()['id']}/resolve",
                           headers=auth(admin_token))
    assert resolved.status_code == 200, resolved.text
    assert _stored(request_id) == "working"
    assert client.get(f"/api/v1/client/projects/{request_id}",
                      headers=auth(client_token)).json()["status"] == "working"


def test_quote_flow_uses_canonical_review_and_working_states(client):
    request_id, client_token, admin_token, _, _ = _setup(client)

    quoted = client.post(f"/api/v1/admin/requests/{request_id}/quote",
                         headers=auth(admin_token), json={"amount": 5000, "currency": "NPR"})
    assert quoted.status_code == 200, quoted.text
    assert _stored(request_id) == "client_review"

    accepted = client.post(f"/api/v1/client/requests/{request_id}/accept-quote",
                           headers=auth(client_token))
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["status"] == "working"
    assert _stored(request_id) == "working"
