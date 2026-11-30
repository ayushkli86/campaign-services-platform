from conftest import auth, login, make_user, register
from app.config import settings


def _request(client, token):
    return client.post("/api/v1/client/requests", headers=auth(token), json={
        "service_type": "photo_editing", "title": "Photo editing test",
        "description": "Please retouch these photos.", "request_data": {},
    }).json()["id"]


def test_upload_validation_versions_and_private_access(client, monkeypatch):
    email, password = register(client, "filesclient")
    token = login(client, email, password)
    request_id = _request(client, token)

    bad = client.post(f"/api/v1/client/files?request_id={request_id}",
                      headers=auth(token),
                      files={"upload": ("malware.exe", b"MZ", "application/octet-stream")})
    assert bad.status_code == 400, bad.text

    first = client.post(f"/api/v1/client/files?request_id={request_id}",
                        headers=auth(token),
                        files={"upload": ("original.png", b"first-version", "image/png")})
    assert first.status_code == 201, first.text
    second = client.post(f"/api/v1/client/files?request_id={request_id}",
                         headers=auth(token),
                         files={"upload": ("original-v2.png", b"second-version", "image/png")})
    assert second.status_code == 201, second.text
    assert first.json()["version"] == 1 and second.json()["version"] == 2

    files = client.get(f"/api/v1/client/files?request_id={request_id}", headers=auth(token)).json()
    assert len(files) == 2 and {f["version"] for f in files} == {1, 2}
    assert all("storage_name" not in f for f in files)  # private path is never exposed

    link = client.get(f"/api/v1/files/{second.json()['id']}/url", headers=auth(token)).json()
    assert link["expires_in"] == 600 and link["filename"] == "original-v2.png"
    assert client.get(link["url"], headers=auth(token)).content == b"second-version"

    # There is deliberately no delete route: file history is append-only.
    assert client.delete(f"/api/v1/files/{first.json()['id']}", headers=auth(token)).status_code == 404

    monkeypatch.setattr(settings, "max_upload_bytes", 5)
    too_large = client.post(f"/api/v1/client/files?request_id={request_id}",
                            headers=auth(token),
                            files={"upload": ("big.png", b"more-than-five-bytes", "image/png")})
    assert too_large.status_code == 413


def test_deliverable_requires_explicit_approval(client):
    email, password = register(client, "deliverableclient")
    token = login(client, email, password)
    request_id = _request(client, token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    uploaded = client.post(f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
                           headers=auth(admin_token),
                           files={"upload": ("final.png", b"approved-later", "image/png")})
    assert uploaded.status_code == 201, uploaded.text
    attachment_id = uploaded.json()["id"]
    assert uploaded.json()["is_final"] is False
    assert client.get("/api/v1/client/deliverables", headers=auth(token)).json() == []

    approved = client.post(f"/api/v1/admin/files/{attachment_id}/approve", headers=auth(admin_token))
    assert approved.status_code == 200 and approved.json()["is_final"] is True
    assert approved.json()["approved_by"] is not None
    assert [d["id"] for d in client.get("/api/v1/client/deliverables", headers=auth(token)).json()] == [attachment_id]
