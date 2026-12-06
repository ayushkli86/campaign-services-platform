"""Admin inbox endpoints: contact messages, notifications and revision queue."""

from conftest import auth, login, make_user, register


def test_admin_contact_messages_and_notifications_are_role_protected(client):
    email, password = register(client, "inboxclient")
    token = login(client, email, password)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    # Create the administrator first so the contact notification is addressed.
    client.post("/api/v1/public/contact", json={
        "name": "Test Visitor", "email": "visitor@example.com",
        "subject": "Question", "message": "Please call me about your services.",
    })
    messages = client.get("/api/v1/admin/contact-messages", headers=auth(admin_token))
    assert messages.status_code == 200, messages.text
    assert any(row["subject"] == "Question" for row in messages.json())

    notices = client.get("/api/v1/admin/notifications", headers=auth(admin_token))
    assert notices.status_code == 200, notices.text
    assert any(row["kind"] == "contact" for row in notices.json())

    assert client.get("/api/v1/admin/contact-messages", headers=auth(token)).status_code in (403, 404)


def test_new_request_creates_a_persistent_admin_notification(client):
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    client_email, client_password = register(client, "request-alert")
    client_token = login(client, client_email, client_password)

    created = client.post("/api/v1/client/requests", headers=auth(client_token), json={
        "service_type": "custom", "title": "Persistent notification test",
        "description": "A request should alert the operations inbox.", "request_data": {},
    })
    assert created.status_code == 200, created.text

    notices = client.get("/api/v1/admin/notifications", headers=auth(admin_token))
    assert notices.status_code == 200, notices.text
    match = next(row for row in notices.json() if row["request_id"] == created.json()["id"])
    assert match["title"] == "New client request"
    assert match["kind"] == "request"
    assert match["is_read"] is False


def test_assignment_notification_is_delivered_only_to_assigned_staff(client):
    staff_id, staff_email, staff_password = make_user("staff")
    _, other_staff_email, other_staff_password = make_user("staff")
    admin_email, admin_password = make_user("admin")[1:]
    client_email, client_password = register(client, "assigned-alert")
    admin_token = login(client, admin_email, admin_password)
    client_token = login(client, client_email, client_password)
    staff_token = login(client, staff_email, staff_password)
    other_staff_token = login(client, other_staff_email, other_staff_password)

    created = client.post("/api/v1/client/requests", headers=auth(client_token), json={
        "service_type": "custom", "title": "Assigned staff notification",
        "description": "Only the assigned staff member should receive the assignment alert.",
        "request_data": {},
    }).json()
    assigned = client.post(
        f"/api/v1/admin/requests/{created['id']}/assign",
        headers=auth(admin_token), json={"staff_id": staff_id},
    )
    assert assigned.status_code == 200, assigned.text

    staff_notices = client.get("/api/v1/admin/notifications", headers=auth(staff_token)).json()
    other_notices = client.get("/api/v1/admin/notifications", headers=auth(other_staff_token)).json()
    assert any(row["title"] == "Request assignment updated" and row["request_id"] == created["id"] for row in staff_notices)
    assert not any(row["request_id"] == created["id"] for row in other_notices)


def test_admin_revision_queue_lists_and_resolves(client):
    email, password = register(client, "revisionclient")
    token = login(client, email, password)
    created = client.post("/api/v1/client/requests", headers=auth(token), json={
        "service_type": "custom", "title": "Revision inbox test",
        "description": "Please prepare a draft for review.", "request_data": {},
    }).json()
    revision = client.post(
        f"/api/v1/client/requests/{created['id']}/revision", headers=auth(token),
        json={"body": "Please use a blue background instead."},
    )
    assert revision.status_code == 201, revision.text

    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    queue = client.get("/api/v1/admin/revisions", headers=auth(admin_token),
                       params={"unresolved_only": True})
    assert queue.status_code == 200, queue.text
    match = next(row for row in queue.json() if row["request_id"] == created["id"])
    assert match["body"] == "Please use a blue background instead."

    resolved = client.post(
        f"/api/v1/admin/revisions/{match['id']}/resolve", headers=auth(admin_token)
    )
    assert resolved.status_code == 200, resolved.text
    after = client.get("/api/v1/admin/revisions", headers=auth(admin_token),
                       params={"unresolved_only": True}).json()
    assert all(row["id"] != match["id"] for row in after)


def test_staff_revision_queue_filters_before_pagination(client):
    staff_id, staff_email, staff_password = make_user("staff")
    staff_token = login(client, staff_email, staff_password)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    client_email, client_password = register(client, "revision-scope")
    client_token = login(client, client_email, client_password)

    assigned_request = client.post(
        "/api/v1/client/requests", headers=auth(client_token), json={
            "service_type": "custom", "title": "Assigned older request",
            "description": "Assigned work", "request_data": {},
        },
    ).json()
    client.post(
        f"/api/v1/client/requests/{assigned_request['id']}/revision",
        headers=auth(client_token), json={"body": "Older assigned revision"},
    )
    assignment = client.post(
        f"/api/v1/admin/requests/{assigned_request['id']}/assign",
        headers=auth(admin_token), json={"staff_id": staff_id},
    )
    assert assignment.status_code == 200, assignment.text

    unassigned_request = client.post(
        "/api/v1/client/requests", headers=auth(client_token), json={
            "service_type": "custom", "title": "Newer unassigned request",
            "description": "Unassigned work", "request_data": {},
        },
    ).json()
    client.post(
        f"/api/v1/client/requests/{unassigned_request['id']}/revision",
        headers=auth(client_token), json={"body": "Newer unassigned revision"},
    )

    queue = client.get(
        "/api/v1/admin/revisions", headers=auth(staff_token),
        params={"unresolved_only": True, "limit": 1},
    )
    assert queue.status_code == 200, queue.text
    rows = queue.json()
    assert len(rows) == 1
    assert rows[0]["request_id"] == assigned_request["id"]
    assert rows[0]["body"] == "Older assigned revision"
