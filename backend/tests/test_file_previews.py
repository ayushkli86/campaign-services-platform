"""Phase 3: private previews and all-or-nothing multi-file validation."""

from conftest import auth, login, make_user, register
from app.config import settings


def _request(client, token):
    return client.post(
        "/api/v1/client/requests",
        headers=auth(token),
        json={
            "service_type": "photo_editing",
            "title": "Preview test request",
            "description": "Please retouch these photos.",
            "request_data": {},
        },
    ).json()["id"]


def _upload(client, token, request_id, name="photo.png", content=b"preview-bytes"):
    return client.post(
        f"/api/v1/client/files?request_id={request_id}",
        headers=auth(token),
        files={"upload": (name, content, "image/png")},
    )


def test_preview_is_private_signed_and_inline(client):
    email, password = register(client, "previewclient")
    token = login(client, email, password)
    request_id = _request(client, token)
    attachment_id = _upload(client, token, request_id).json()["id"]

    link = client.get(f"/api/v1/files/{attachment_id}/preview", headers=auth(token))
    assert link.status_code == 200, link.text
    url = link.json()["url"]
    assert "inline=1" in url and link.json()["filename"] == "photo.png"

    preview = client.get(url, headers=auth(token))
    assert preview.status_code == 200, preview.text
    assert preview.content == b"preview-bytes"
    assert preview.headers["content-type"].startswith("image/png")
    assert preview.headers["content-disposition"].startswith("inline")

    # Still private: neither another client nor a tampered link can preview it.
    other_email, other_password = register(client, "previewother")
    other_token = login(client, other_email, other_password)
    assert client.get(f"/api/v1/files/{attachment_id}/preview", headers=auth(other_token)).status_code == 404
    assert client.get(url, headers=auth(other_token)).status_code in (403, 404)
    assert client.get(url.replace("token=", "token=x"), headers=auth(token)).status_code == 403

    # The ordinary download link is unchanged and still forces a download.
    download_url = client.get(f"/api/v1/files/{attachment_id}/url", headers=auth(token)).json()["url"]
    assert client.get(download_url, headers=auth(token)).headers["content-disposition"].startswith("attachment")


def test_invalid_bulk_batch_stores_nothing(client, monkeypatch, tmp_path):
    storage = tmp_path / "uploads"
    monkeypatch.setattr(settings, "upload_dir", str(storage))
    email, password = register(client, "bulkclient")
    token = login(client, email, password)
    request_id = _request(client, token)
    url = f"/api/v1/client/files/bulk?request_id={request_id}"

    bad_type = client.post(
        url,
        headers=auth(token),
        files=[
            ("uploads", ("first.png", b"valid", "image/png")),
            ("uploads", ("malware.exe", b"bad", "application/octet-stream")),
        ],
    )
    assert bad_type.status_code == 400, bad_type.text
    assert "malware.exe" in bad_type.json()["detail"]
    assert not storage.exists() or list(storage.glob("*")) == []

    empty = client.post(
        url,
        headers=auth(token),
        files=[
            ("uploads", ("first.png", b"valid", "image/png")),
            ("uploads", ("empty.png", b"", "image/png")),
        ],
    )
    assert empty.status_code == 400 and "empty.png" in empty.json()["detail"]
    assert not storage.exists() or list(storage.glob("*")) == []

    monkeypatch.setattr(settings, "max_upload_bytes", 5)
    oversized = client.post(
        url,
        headers=auth(token),
        files=[
            ("uploads", ("ok.png", b"tiny", "image/png")),
            ("uploads", ("big.png", b"more-than-five-bytes", "image/png")),
        ],
    )
    assert oversized.status_code == 413 and "big.png" in oversized.json()["detail"]
    assert not storage.exists() or list(storage.glob("*")) == []

    assert client.get(f"/api/v1/client/files?request_id={request_id}", headers=auth(token)).json() == []


def test_valid_bulk_batch_uploads_every_file_in_order(client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path / "uploads"))
    email, password = register(client, "bulkgood")
    token = login(client, email, password)
    request_id = _request(client, token)

    response = client.post(
        f"/api/v1/client/files/bulk?request_id={request_id}",
        headers=auth(token),
        files=[
            ("uploads", ("one.png", b"one", "image/png")),
            ("uploads", ("two.png", b"two", "image/png")),
        ],
    )
    assert response.status_code == 201, response.text
    rows = response.json()
    assert [row["original_name"] for row in rows] == ["one.png", "two.png"]
    assert [row["version"] for row in rows] == [1, 2]
    assert all("storage_name" not in row for row in rows)


def test_bulk_upload_enforces_total_batch_limit_and_cleans_temp_files(client, monkeypatch, tmp_path):
    storage = tmp_path / "batch-limit"
    monkeypatch.setattr(settings, "upload_dir", str(storage))
    monkeypatch.setattr(settings, "max_upload_bytes", 5)
    email, password = register(client, "bulk-total-limit")
    token = login(client, email, password)
    request_id = _request(client, token)

    response = client.post(
        f"/api/v1/client/files/bulk?request_id={request_id}",
        headers=auth(token),
        files=[
            ("uploads", ("first.png", b"1234", "image/png")),
            ("uploads", ("second.png", b"5678", "image/png")),
        ],
    )
    assert response.status_code == 413
    assert "Combined upload" in response.json()["detail"]
    assert not storage.exists() or list(storage.iterdir()) == []


def test_bulk_upload_cannot_bypass_terminal_request_guard(client, tmp_path, monkeypatch):
    storage = tmp_path / "terminal-bulk"
    monkeypatch.setattr(settings, "upload_dir", str(storage))
    email, password = register(client, "bulk-terminal")
    token = login(client, email, password)
    request_id = _request(client, token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    finished = client.post(
        f"/api/v1/admin/requests/{request_id}/status",
        headers=auth(admin_token), json={"status": "finished"},
    )
    assert finished.status_code == 200

    response = client.post(
        f"/api/v1/client/files/bulk?request_id={request_id}",
        headers=auth(token),
        files=[("uploads", ("extra.png", b"extra", "image/png"))],
    )
    assert response.status_code == 409
    assert not storage.exists() or list(storage.iterdir()) == []
