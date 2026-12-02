"""Assigned client follow-up tests."""

from datetime import datetime, timedelta, timezone

from conftest import auth, login, make_user


def _manager_token(client):
    _, email, password = make_user("manager")
    return login(client, email, password)


def test_manager_creates_follow_up_and_staff_completes_assigned_item(client):
    manager_token = _manager_token(client)
    client_id, _, _ = make_user("client")
    staff_id, staff_email, staff_password = make_user("staff")
    due_at = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()

    created = client.post(
        "/api/v1/admin/follow-ups",
        headers=auth(manager_token),
        json={
            "client_id": client_id,
            "title": "Confirm quotation approval",
            "notes": "Call the client and record their decision.",
            "assigned_to": staff_id,
            "due_at": due_at,
            "priority": "high",
        },
    )
    assert created.status_code == 201, created.text
    item = created.json()
    assert item["client_id"] == client_id
    assert item["assigned_to"] == staff_id
    assert item["status"] == "open"
    assert item["priority"] == "high"

    staff_token = login(client, staff_email, staff_password)
    staff_rows = client.get("/api/v1/admin/follow-ups", headers=auth(staff_token))
    assert staff_rows.status_code == 200
    assert [row["id"] for row in staff_rows.json()] == [item["id"]]

    completed = client.patch(
        f"/api/v1/admin/follow-ups/{item['id']}",
        headers=auth(staff_token),
        json={"status": "completed", "outcome": "Client approved the quotation."},
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"
    assert completed.json()["outcome"] == "Client approved the quotation."
    assert completed.json()["completed_at"] is not None


def test_staff_cannot_see_or_change_another_staff_members_follow_up(client):
    manager_token = _manager_token(client)
    client_id, _, _ = make_user("client")
    staff_id, _, _ = make_user("staff")
    other_id, staff_email, staff_password = make_user("staff")

    created = client.post(
        "/api/v1/admin/follow-ups",
        headers=auth(manager_token),
        json={
            "client_id": client_id,
            "title": "Check campaign brief",
            "assigned_to": staff_id,
        },
    )
    assert created.status_code == 201, created.text

    other_token = login(client, staff_email, staff_password)
    assert client.get("/api/v1/admin/follow-ups", headers=auth(other_token)).json() == []
    denied = client.patch(
        f"/api/v1/admin/follow-ups/{created.json()['id']}",
        headers=auth(other_token),
        json={"status": "completed"},
    )
    assert denied.status_code == 404


def test_follow_up_validates_client_request_and_active_assignee(client):
    manager_token = _manager_token(client)
    client_id, _, _ = make_user("client")
    _, other_email, other_password = make_user("client")
    staff_id, _, _ = make_user("staff")

    invalid_client = client.post(
        "/api/v1/admin/follow-ups",
        headers=auth(manager_token),
        json={"client_id": staff_id, "title": "Invalid client link"},
    )
    assert invalid_client.status_code == 404

    other_token = login(client, other_email, other_password)
    request = client.post(
        "/api/v1/client/requests",
        headers=auth(other_token),
        json={
            "service_type": "custom",
            "title": "Request for relationship validation",
            "description": "This request belongs to another client.",
            "request_data": {},
        },
    )
    assert request.status_code == 200, request.text

    mismatched_request = client.post(
        "/api/v1/admin/follow-ups",
        headers=auth(manager_token),
        json={
            "client_id": client_id,
            "request_id": request.json()["id"],
            "title": "Request ownership check",
        },
    )
    assert mismatched_request.status_code == 422

    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    inactive_staff = client.patch(
        f"/api/v1/admin/staff/{staff_id}",
        headers=auth(admin_token),
        json={"is_active": False},
    )
    assert inactive_staff.status_code == 200

    invalid_assignee = client.post(
        "/api/v1/admin/follow-ups",
        headers=auth(manager_token),
        json={"client_id": client_id, "title": "Inactive assignee", "assigned_to": staff_id},
    )
    assert invalid_assignee.status_code == 422


def test_overdue_filter_only_returns_open_items_past_due(client):
    manager_token = _manager_token(client)
    client_id, _, _ = make_user("client")
    past_due = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    future_due = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()

    for title, due_at in (("Overdue callback", past_due), ("Future callback", future_due)):
        response = client.post(
            "/api/v1/admin/follow-ups",
            headers=auth(manager_token),
            json={"client_id": client_id, "title": title, "due_at": due_at},
        )
        assert response.status_code == 201, response.text

    response = client.get(
        "/api/v1/admin/follow-ups?overdue_only=true",
        headers=auth(manager_token),
    )
    assert response.status_code == 200
    assert [item["title"] for item in response.json()] == ["Overdue callback"]


def test_client_users_cannot_access_follow_up_management(client):
    _, email, password = make_user("client")
    token = login(client, email, password)
    response = client.get("/api/v1/admin/follow-ups", headers=auth(token))
    assert response.status_code == 403
