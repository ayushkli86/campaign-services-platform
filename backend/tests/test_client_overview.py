"""Management-only client relationship overview endpoint."""

from conftest import auth, login, make_user, register


def test_client_overview_combines_client_requests_and_messages(client):
    _, manager_email, manager_password = make_user("manager")
    manager_token = login(client, manager_email, manager_password)
    client_email, client_password = register(client, "overview-client")
    client_token = login(client, client_email, client_password)

    created = client.post(
        "/api/v1/client/requests",
        headers=auth(client_token),
        json={
            "service_type": "custom",
            "title": "Election campaign artwork",
            "description": "Artwork and social media assets.",
            "request_data": {},
        },
    )
    assert created.status_code == 200, created.text
    request = created.json()

    sent = client.post(
        "/api/v1/client/messages",
        headers=auth(client_token),
        json={"request_id": request["id"], "body": "Please confirm the delivery date."},
    )
    assert sent.status_code == 201, sent.text

    client_id = client.get("/api/v1/auth/me", headers=auth(client_token)).json()["id"]
    response = client.get(
        f"/api/v1/admin/clients/{client_id}/overview",
        headers=auth(manager_token),
    )
    assert response.status_code == 200, response.text
    data = response.json()

    assert data["client"]["email"] == client_email
    assert data["summary"]["total_requests"] == 1
    assert data["summary"]["active_requests"] == 1
    assert data["recent_requests"][0]["public_id"] == request["public_id"]
    assert data["recent_messages"][0]["body"] == "Please confirm the delivery date."
    assert data["summary"]["financials"] == []
    assert "password_hash" not in data["client"]


def test_client_overview_is_not_available_to_clients_or_staff(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    client_email, client_password = register(client, "overview-private")
    client_token = login(client, client_email, client_password)

    clients = client.get("/api/v1/admin/clients", headers=auth(admin_token)).json()
    client_id = next(row["id"] for row in clients if row["email"] == client_email)

    denied = client.get(
        f"/api/v1/admin/clients/{client_id}/overview",
        headers=auth(client_token),
    )
    assert denied.status_code == 403

    _, staff_email, staff_password = make_user("staff")
    staff_token = login(client, staff_email, staff_password)
    denied_staff = client.get(
        f"/api/v1/admin/clients/{client_id}/overview",
        headers=auth(staff_token),
    )
    assert denied_staff.status_code == 403


def test_client_overview_returns_404_for_non_client_account(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    staff_id, _, _ = make_user("staff")

    response = client.get(
        f"/api/v1/admin/clients/{staff_id}/overview",
        headers=auth(admin_token),
    )
    assert response.status_code == 404


def test_client_overview_includes_unified_activity_history(client):
    _, manager_email, manager_password = make_user("manager")
    manager_token = login(client, manager_email, manager_password)
    client_email, client_password = register(client, "timeline-client")
    client_token = login(client, client_email, client_password)

    created = client.post("/api/v1/client/requests", headers=auth(client_token), json={
        "service_type": "custom", "title": "Timeline campaign design",
        "description": "Create campaign assets and social graphics.", "request_data": {},
    })
    assert created.status_code == 200, created.text
    request = created.json()

    message = client.post("/api/v1/client/messages", headers=auth(client_token), json={
        "request_id": request["id"], "body": "Please confirm the first draft date.",
    })
    assert message.status_code == 201, message.text

    uploaded = client.post(
        f"/api/v1/admin/files?request_id={request['id']}&kind=deliverable",
        headers=auth(manager_token),
        files={"upload": ("first-draft.png", b"draft-content", "image/png")},
    )
    assert uploaded.status_code == 201, uploaded.text

    approved = client.post(
        f"/api/v1/admin/files/{uploaded.json()['id']}/approve",
        headers=auth(manager_token),
    )
    assert approved.status_code == 200, approved.text

    status = client.post(
        f"/api/v1/admin/requests/{request['id']}/status",
        headers=auth(manager_token),
        json={"status": "working"},
    )
    assert status.status_code == 200, status.text

    follow_up = client.post("/api/v1/admin/follow-ups", headers=auth(manager_token), json={
        "client_id": client.get("/api/v1/auth/me", headers=auth(client_token)).json()["id"],
        "request_id": request["id"], "title": "Confirm final artwork details",
        "notes": "Internal follow-up note.",
    })
    assert follow_up.status_code == 201, follow_up.text

    client_id = client.get("/api/v1/auth/me", headers=auth(client_token)).json()["id"]
    overview = client.get(
        f"/api/v1/admin/clients/{client_id}/overview", headers=auth(manager_token)
    )
    assert overview.status_code == 200, overview.text
    activity = overview.json()["recent_activity"]
    titles = [item["title"] for item in activity]
    assert "Request created" in titles
    assert "Project message" in titles
    assert "Deliverable uploaded" in titles
    assert "Deliverable approved" in titles
    assert "Request status changed" in titles
    assert all(activity[i]["created_at"] >= activity[i + 1]["created_at"] for i in range(len(activity) - 1))
