"""Client tracking: status notifications, owned timeline and internal-note safety."""

from conftest import auth, login, make_user, register


def _client_token(client):
    email, password = register(client, "tracking")
    return login(client, email, password)


def _request(client, token, title="Tracking verification"):
    response = client.post("/api/v1/client/requests", headers=auth(token), json={
        "service_type": "custom", "title": title,
        "description": "Client tracking verification.", "request_data": {},
    })
    assert response.status_code == 200, response.text
    return response.json()


def _history(client, token, request_id):
    response = client.get(f"/api/v1/client/requests/{request_id}/status-history", headers=auth(token))
    assert response.status_code == 200, response.text
    return response.json()


def test_status_change_notifies_client_without_exposing_internal_notes(client):
    client_token = _client_token(client)
    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    request = _request(client, client_token)

    changed = client.post(f"/api/v1/admin/requests/{request['id']}/status",
                          headers=auth(admin_token),
                          json={"status": "working", "note": "internal only — do not show"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["status"] == "working"

    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    status_notes = [note for note in notes if note["kind"] == "status"]
    assert status_notes, notes
    newest = status_notes[0]
    assert newest["request_id"] == request["id"]
    assert "Working" in newest["title"]
    assert request["public_id"] in newest["body"]
    assert "internal only" not in newest["title"] + newest["body"]

    detail = client.get(f"/api/v1/admin/projects/{request['id']}", headers=auth(admin_token)).json()
    assert "internal only" in detail["internal_notes"]

    history = _history(client, client_token, request["id"])
    latest = history[0]
    assert latest["previous_status"] == "submitted"
    assert latest["status"] == "working"
    assert latest["previous_label"] == "Submitted" and latest["label"] == "Working"
    assert latest["changed_at"]
    assert all("internal only" not in str(entry) for entry in history)


def test_status_history_is_scoped_to_the_client(client):
    owner_token = _client_token(client)
    request = _request(client, owner_token)
    _history(client, owner_token, request["id"])

    stranger_token = _client_token(client)
    denied = client.get(f"/api/v1/client/requests/{request['id']}/status-history",
                        headers=auth(stranger_token))
    assert denied.status_code == 404, denied.text


def test_only_status_changes_appear_in_the_timeline(client):
    client_token = _client_token(client)
    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    request = _request(client, client_token)

    assert client.post(f"/api/v1/admin/requests/{request['id']}/notes",
                       headers=auth(admin_token), params={"body": "a private note"}).status_code == 200
    assert client.post("/api/v1/client/messages", headers=auth(client_token), json={
        "request_id": request["id"], "body": "a client message",
    }).status_code == 201
    assert client.post(f"/api/v1/admin/requests/{request['id']}/status",
                       headers=auth(admin_token), json={"status": "under_review"}).status_code == 200

    history = _history(client, client_token, request["id"])
    assert len(history) == 1
    assert history[0]["status"] == "under_review"
