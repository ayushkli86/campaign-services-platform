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
