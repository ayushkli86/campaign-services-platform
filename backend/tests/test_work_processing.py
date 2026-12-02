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


def test_terminal_requests_cannot_be_reopened_by_quote_or_revision(client):
    request_id, client_token, admin_token, _, _ = _setup(client)
    assert _status(client, admin_token, request_id, "finished").status_code == 200

    quote = client.post(
        f"/api/v1/admin/requests/{request_id}/quote",
        headers=auth(admin_token),
        json={"amount": 5000, "currency": "NPR"},
    )
    assert quote.status_code == 409

    revision = client.post(
        f"/api/v1/client/requests/{request_id}/revision",
        headers=auth(client_token),
        json={"body": "Please make another change."},
    )
    assert revision.status_code == 409
    assert _stored(request_id) == "finished"


def test_quote_acceptance_requires_an_actual_quote_amount(client):
    request_id, client_token, admin_token, _, _ = _setup(client)
    assert _status(client, admin_token, request_id, "client_review").status_code == 200

    accepted = client.post(
        f"/api/v1/client/requests/{request_id}/accept-quote",
        headers=auth(client_token),
    )
    assert accepted.status_code == 409
    assert _stored(request_id) == "client_review"


def test_revision_cannot_be_resolved_twice(client):
    request_id, client_token, admin_token, _, _ = _setup(client)
    revision = client.post(
        f"/api/v1/client/requests/{request_id}/revision",
        headers=auth(client_token),
        json={"body": "Please adjust the final layout."},
    )
    assert revision.status_code == 201
    revision_id = revision.json()["id"]

    first = client.post(f"/api/v1/admin/revisions/{revision_id}/resolve", headers=auth(admin_token))
    assert first.status_code == 200
    second = client.post(f"/api/v1/admin/revisions/{revision_id}/resolve", headers=auth(admin_token))
    assert second.status_code == 409
    assert _stored(request_id) == "working"


def test_inactive_staff_cannot_be_assigned_to_a_request(client):
    request_id, _, admin_token, _, staff_id = _setup(client)
    deactivated = client.patch(
        f"/api/v1/admin/staff/{staff_id}",
        headers=auth(admin_token),
        json={"is_active": False},
    )
    assert deactivated.status_code == 200

    assigned = client.post(
        f"/api/v1/admin/requests/{request_id}/assign",
        headers=auth(admin_token),
        json={"staff_id": staff_id},
    )
    assert assigned.status_code == 400
    assert "active staff" in assigned.json()["detail"]


def test_project_search_and_status_filter_run_before_pagination(client):
    request_id, _, admin_token, _, _ = _setup(client)
    with TestSession() as db:
        request = db.get(ServiceRequest, request_id)
        request.status = "completed"  # legacy value retained by older rows
        db.commit()

    response = client.get(
        "/api/v1/admin/projects",
        headers=auth(admin_token),
        params={"status": "finished", "q": "Work processing test", "limit": 1},
    )
    assert response.status_code == 200, response.text
    assert len(response.json()) == 1
    assert response.json()[0]["id"] == request_id
    assert response.json()[0]["status"] == "finished"


def test_negative_pagination_offsets_are_rejected(client):
    _, _, admin_token, _, _ = _setup(client)
    assert client.get("/api/v1/admin/projects?skip=-1", headers=auth(admin_token)).status_code == 422
    assert client.get("/api/v1/admin/clients?skip=-1", headers=auth(admin_token)).status_code == 422


def test_staff_client_directory_only_includes_clients_with_assigned_work(client):
    request_id, client_token, admin_token, staff_token, _ = _setup(client)
    assigned_client_id = client.get("/api/v1/auth/me", headers=auth(client_token)).json()["id"]

    other_email, other_password = register(client, "unassigned-directory-client")
    other_token = login(client, other_email, other_password)
    other_id = client.get("/api/v1/auth/me", headers=auth(other_token)).json()["id"]
    other_request = client.post("/api/v1/client/requests", headers=auth(other_token), json={
        "service_type": "graphic_design", "title": "Unassigned client project",
        "description": "This work belongs to another client.", "request_data": {},
    })
    assert other_request.status_code == 200

    staff_rows = client.get("/api/v1/admin/clients", headers=auth(staff_token))
    assert staff_rows.status_code == 200, staff_rows.text
    visible_ids = {row["id"] for row in staff_rows.json()}
    assert assigned_client_id in visible_ids
    assert other_id not in visible_ids

    manager_email, manager_password = make_user("manager")[1:]
    manager_token = login(client, manager_email, manager_password)
    manager_rows = client.get("/api/v1/admin/clients", headers=auth(manager_token))
    assert manager_rows.status_code == 200
    assert other_id in {row["id"] for row in manager_rows.json()}


def test_staff_overview_is_scoped_and_hides_financial_totals(client):
    request_id, client_token, _, staff_token, _ = _setup(client)
    other_email, other_password = register(client, "overview-other-client")
    other_token = login(client, other_email, other_password)
    other_request = client.post("/api/v1/client/requests", headers=auth(other_token), json={
        "service_type": "photo_editing", "title": "Unassigned dashboard request",
        "description": "Not assigned to the current staff member.", "request_data": {},
    })
    assert other_request.status_code == 200

    response = client.get("/api/v1/admin/overview?period=30d", headers=auth(staff_token))
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["clients_total"] == 1
    assert data["new_requests_in_period"] == 1
    assert {row["id"] for row in data["recent_requests"]} == {request_id}
    assert sum(data["requests_by_status"].values()) == 1
    assert data["payments_received_in_period"] == 0
    assert data["outstanding_invoices"] == 0
    assert not any(data["sms_by_status"].values())
    assert data["active_staff"] == []


def test_super_admin_can_finish_requests_and_use_planning_controls(client):
    request_id, _, _, _, _ = _setup(client)
    _, super_email, super_password = make_user("super_admin")
    super_token = login(client, super_email, super_password)

    planned = client.post(
        f"/api/v1/admin/requests/{request_id}/plan",
        headers=auth(super_token),
        json={"priority": "high", "deadline": "2026-12-20"},
    )
    assert planned.status_code == 200, planned.text

    finished = _status(client, super_token, request_id, "finished")
    assert finished.status_code == 200, finished.text
    assert finished.json()["status"] == "finished"


def test_request_payload_is_bounded_and_rejects_unknown_fields(client):
    email, password = register(client, "request-validation")
    token = login(client, email, password)
    base = {
        "service_type": "graphic_design",
        "title": "A valid request title",
        "description": "A sufficiently detailed description.",
    }

    extra = client.post("/api/v1/client/requests", headers=auth(token), json={
        **base, "unexpected_role": "admin",
    })
    assert extra.status_code == 422

    oversized = client.post("/api/v1/client/requests", headers=auth(token), json={
        **base, "request_data": {"details": "x" * 21000},
    })
    assert oversized.status_code == 422

    blank = client.post("/api/v1/client/requests", headers=auth(token), json={
        **base, "title": "   ",
    })
    assert blank.status_code == 422

    valid = client.post("/api/v1/client/requests", headers=auth(token), json=base)
    assert valid.status_code == 200, valid.text
