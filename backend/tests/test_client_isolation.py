from conftest import auth, login, make_user, register


def _new_request(client, token, title="Isolation test project"):
    response = client.post(
        "/api/v1/client/requests",
        headers=auth(token),
        json={
            "service_type": "video_editing",
            "title": title,
            "description": "Footage needs editing and subtitles.",
            "request_data": {"video_type": "promo"},
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_clients_only_see_their_own_projects_and_messages(client):
    a_email, a_password = register(client, "clienta")
    b_email, b_password = register(client, "clientb")
    a_token, b_token = login(client, a_email, a_password), login(client, b_email, b_password)
    a_id = client.get("/api/v1/auth/me", headers=auth(a_token)).json()["id"]
    b_id = client.get("/api/v1/auth/me", headers=auth(b_token)).json()["id"]

    a_request = _new_request(client, a_token, "Client A footage")
    b_request = _new_request(client, b_token, "Client B footage")

    a_projects = client.get("/api/v1/client/projects", headers=auth(a_token)).json()
    assert a_projects and all(p["client_id"] == a_id for p in a_projects)
    b_projects = client.get("/api/v1/client/projects", headers=auth(b_token)).json()
    assert all(p["client_id"] == b_id for p in b_projects)

    assert client.get(f"/api/v1/client/projects/{b_request}", headers=auth(a_token)).status_code == 404
    assert client.get(f"/api/v1/client/projects/{a_request}", headers=auth(b_token)).status_code == 404
    assert client.post("/api/v1/client/messages", headers=auth(a_token),
                       json={"request_id": b_request, "body": "should not be visible"}).status_code == 404

    sent = client.post("/api/v1/client/messages", headers=auth(a_token),
                       json={"request_id": a_request, "body": "My editor, please check the audio."})
    assert sent.status_code == 201, sent.text
    for message in client.get("/api/v1/client/messages", headers=auth(b_token)).json():
        assert message["request_id"] != a_request


def test_internal_notes_never_reach_clients(client):
    email, password = register(client, "notesclient")
    token = login(client, email, password)
    request_id = _new_request(client, token)

    admin = make_user("admin")[1:]
    admin_token = login(client, admin[0], admin[1])
    note = client.post(f"/api/v1/admin/requests/{request_id}/notes?body=INTERNAL-ONLY-MARKER",
                       headers=auth(admin_token))
    assert note.status_code == 200, note.text

    client_view = client.get(f"/api/v1/client/projects/{request_id}", headers=auth(token)).json()
    assert "internal_notes" not in client_view
    assert "INTERNAL-ONLY-MARKER" not in str(client_view)

    admin_view = client.get(f"/api/v1/admin/projects/{request_id}", headers=auth(admin_token)).json()
    assert "INTERNAL-ONLY-MARKER" in admin_view["internal_notes"]
    for message in client.get("/api/v1/client/messages", headers=auth(token)).json():
        assert message["is_internal"] is False


def test_private_files_are_not_accessible_to_other_clients(client):
    a_email, a_password = register(client, "filea")
    b_email, b_password = register(client, "fileb")
    a_token, b_token = login(client, a_email, a_password), login(client, b_email, b_password)
    a_request = _new_request(client, a_token)

    uploaded = client.post(
        f"/api/v1/client/files?request_id={a_request}",
        headers=auth(a_token),
        files={"upload": ("brief.png", b"not-a-real-png-but-bytes", "image/png")},
    )
    assert uploaded.status_code == 201, uploaded.text
    attachment_id = uploaded.json()["id"]

    assert client.get(f"/api/v1/files/{attachment_id}/url", headers=auth(b_token)).status_code == 404
    link_response = client.get(f"/api/v1/files/{attachment_id}/url", headers=auth(a_token))
    assert link_response.status_code == 200, link_response.text
    link = link_response.json()["url"]
    assert client.get(link, headers=auth(b_token)).status_code in (403, 404)
    assert client.get(link + "&token=tampered", headers=auth(a_token)).status_code == 403

    downloaded = client.get(link, headers=auth(a_token))
    assert downloaded.status_code == 200
    assert downloaded.content == b"not-a-real-png-but-bytes"
