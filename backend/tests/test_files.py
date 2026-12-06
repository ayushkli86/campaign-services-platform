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


def test_client_cannot_list_or_download_unapproved_staff_files(client):
    email, password = register(client, "private-draft-files")
    client_token = login(client, email, password)
    request_id = _request(client, client_token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    draft = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=draft",
        headers=auth(admin_token),
        files={"upload": ("internal-draft.png", b"private-draft", "image/png")},
    )
    deliverable = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
        headers=auth(admin_token),
        files={"upload": ("pending-final.png", b"pending-final", "image/png")},
    )
    assert draft.status_code == 201 and deliverable.status_code == 201

    visible = client.get(f"/api/v1/client/files?request_id={request_id}", headers=auth(client_token))
    assert visible.status_code == 200
    assert visible.json() == []

    for attachment_id in (draft.json()["id"], deliverable.json()["id"]):
        assert client.get(f"/api/v1/files/{attachment_id}/url", headers=auth(client_token)).status_code == 404
        assert client.get(f"/api/v1/files/{attachment_id}/preview", headers=auth(client_token)).status_code == 404

    approved = client.post(
        f"/api/v1/admin/files/{deliverable.json()['id']}/approve", headers=auth(admin_token)
    )
    assert approved.status_code == 200
    visible_after_approval = client.get(
        f"/api/v1/client/files?request_id={request_id}", headers=auth(client_token)
    ).json()
    assert [row["id"] for row in visible_after_approval] == [deliverable.json()["id"]]


def test_only_latest_deliverable_version_can_be_approved(client):
    email, password = register(client, "latest-deliverable")
    client_token = login(client, email, password)
    request_id = _request(client, client_token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    older = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
        headers=auth(admin_token),
        files={"upload": ("v1.png", b"version-one", "image/png")},
    ).json()
    newer = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
        headers=auth(admin_token),
        files={"upload": ("v2.png", b"version-two", "image/png")},
    ).json()

    stale_approval = client.post(
        f"/api/v1/admin/files/{older['id']}/approve", headers=auth(admin_token)
    )
    assert stale_approval.status_code == 409
    assert "newer deliverable" in stale_approval.json()["detail"]

    latest_approval = client.post(
        f"/api/v1/admin/files/{newer['id']}/approve", headers=auth(admin_token)
    )
    assert latest_approval.status_code == 200

    duplicate_approval = client.post(
        f"/api/v1/admin/files/{newer['id']}/approve", headers=auth(admin_token)
    )
    assert duplicate_approval.status_code == 409


def test_terminal_request_rejects_new_uploads_and_deliverable_approval(client):
    email, password = register(client, "terminal-file-workflow")
    client_token = login(client, email, password)
    request_id = _request(client, client_token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    deliverable = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
        headers=auth(admin_token),
        files={"upload": ("result.png", b"result", "image/png")},
    )
    assert deliverable.status_code == 201

    finished = client.post(
        f"/api/v1/admin/requests/{request_id}/status",
        headers=auth(admin_token),
        json={"status": "finished"},
    )
    assert finished.status_code == 200

    approval = client.post(
        f"/api/v1/admin/files/{deliverable.json()['id']}/approve", headers=auth(admin_token)
    )
    assert approval.status_code == 409

    source_upload = client.post(
        f"/api/v1/client/files?request_id={request_id}",
        headers=auth(client_token),
        files={"upload": ("extra.png", b"extra", "image/png")},
    )
    assert source_upload.status_code == 409

    staff_upload = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=draft",
        headers=auth(admin_token),
        files={"upload": ("draft.png", b"draft", "image/png")},
    )
    assert staff_upload.status_code == 409


def test_upload_rolls_back_database_and_disk_when_notification_fails(client, monkeypatch, tmp_path):
    from app.models import Attachment
    from conftest import TestSession

    storage = tmp_path / "private-uploads"
    monkeypatch.setattr(settings, "upload_dir", str(storage))
    email, password = register(client, "upload-notify-failure")
    token = login(client, email, password)
    request_id = _request(client, token)

    def fail_notification(*args, **kwargs):
        raise RuntimeError("simulated notification failure")

    monkeypatch.setattr("app.api.files.publish", fail_notification)
    try:
        response = client.post(
            f"/api/v1/client/files?request_id={request_id}",
            headers=auth(token),
            files={"upload": ("source.png", b"source-bytes", "image/png")},
        )
    except RuntimeError:
        pass
    else:
        assert response.status_code >= 500

    assert not storage.exists() or list(storage.iterdir()) == []
    with TestSession() as db:
        assert db.query(Attachment).filter_by(request_id=request_id).count() == 0


def test_approval_rechecks_latest_version_after_request_lock(client):
    email, password = register(client, "approval-race")
    client_token = login(client, email, password)
    request_id = _request(client, client_token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    first = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
        headers=auth(admin_token), files={"upload": ("v1.png", b"v1", "image/png")},
    )
    second = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
        headers=auth(admin_token), files={"upload": ("v2.png", b"v2", "image/png")},
    )
    assert first.status_code == 201 and second.status_code == 201

    old_approval = client.post(
        f"/api/v1/admin/files/{first.json()['id']}/approve", headers=auth(admin_token)
    )
    assert old_approval.status_code == 409

    latest_approval = client.post(
        f"/api/v1/admin/files/{second.json()['id']}/approve", headers=auth(admin_token)
    )
    assert latest_approval.status_code == 200


def test_download_rejects_corrupted_storage_paths(client):
    import uuid
    from conftest import TestSession
    from app.models import Attachment

    email, password = register(client, "corrupt-storage-path")
    token = login(client, email, password)
    request_id = _request(client, token)
    uploaded = client.post(
        f"/api/v1/client/files?request_id={request_id}",
        headers=auth(token),
        files={"upload": ("safe.png", b"private-bytes", "image/png")},
    )
    assert uploaded.status_code == 201
    attachment_id = uploaded.json()["id"]
    signed = client.get(f"/api/v1/files/{attachment_id}/url", headers=auth(token)).json()["url"]

    with TestSession() as db:
        attachment = db.get(Attachment, attachment_id)
        attachment.storage_name = f"../../etc/passwd-{uuid.uuid4().hex}"
        db.commit()

    response = client.get(signed, headers=auth(token))
    assert response.status_code == 404


def test_client_deliverables_only_returns_approved_deliverable_kind(client):
    from app.models import Attachment
    from conftest import TestSession

    email, password = register(client, "approved-kind-filter")
    client_token = login(client, email, password)
    request_id = _request(client, client_token)
    source = client.post(
        f"/api/v1/client/files?request_id={request_id}",
        headers=auth(client_token),
        files={"upload": ("source.png", b"source", "image/png")},
    )
    assert source.status_code == 201
    with TestSession() as db:
        row = db.get(Attachment, source.json()["id"])
        row.is_final = True  # simulate inconsistent legacy/tampered metadata
        db.commit()

    rows = client.get("/api/v1/client/deliverables", headers=auth(client_token)).json()
    assert rows == []


def test_staff_file_access_is_limited_to_assigned_requests(client):
    email, password = register(client, "file-assignment-client")
    client_token = login(client, email, password)
    request_id = _request(client, client_token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)
    staff_id, staff_email, staff_password = make_user("staff")
    _, other_email, other_password = make_user("staff")
    staff_token = login(client, staff_email, staff_password)
    other_token = login(client, other_email, other_password)

    assigned = client.post(
        f"/api/v1/admin/requests/{request_id}/assign",
        headers=auth(admin_token), json={"staff_id": staff_id},
    )
    assert assigned.status_code == 200, assigned.text

    uploaded = client.post(
        f"/api/v1/admin/files?request_id={request_id}&kind=draft",
        headers=auth(admin_token),
        files={"upload": ("private-draft.pdf", b"private-draft", "application/pdf")},
    )
    assert uploaded.status_code == 201, uploaded.text
    attachment_id = uploaded.json()["id"]

    visible = client.get("/api/v1/admin/files", headers=auth(staff_token))
    assert visible.status_code == 200
    assert attachment_id in {row["id"] for row in visible.json()}
    assert client.get("/api/v1/admin/files", headers=auth(other_token)).json() == []
    assert client.get(
        f"/api/v1/files/{attachment_id}/url", headers=auth(other_token)
    ).status_code == 404

    signed = client.get(
        f"/api/v1/files/{attachment_id}/url", headers=auth(staff_token)
    )
    assert signed.status_code == 200
    assert client.get(signed.json()["url"], headers=auth(staff_token)).content == b"private-draft"


def test_staff_upload_only_notifies_client_after_approval(client):
    email, password = register(client, "upload-notify-late")
    token = login(client, email, password)
    request_id = _request(client, token)
    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    def client_notifications():
        listed = client.get("/api/v1/client/notifications", headers=auth(token))
        assert listed.status_code == 200, listed.text
        return listed.json()

    assert client_notifications() == []

    # A draft is never visible to the client, and an unapproved deliverable is
    # filtered out of both client file lists — neither may raise a notification.
    for kind, name in (("draft", "private-draft.pdf"), ("deliverable", "final.pdf")):
        uploaded = client.post(
            f"/api/v1/admin/files?request_id={request_id}&kind={kind}",
            headers=auth(admin_token),
            files={"upload": (name, b"payload", "application/pdf")},
        )
        assert uploaded.status_code == 201, uploaded.text
        assert client.get("/api/v1/client/files", headers=auth(token)).json() == []
        assert client.get("/api/v1/client/deliverables", headers=auth(token)).json() == []
        assert client_notifications() == []

    deliverable_id = uploaded.json()["id"]
    approved = client.post(f"/api/v1/admin/files/{deliverable_id}/approve", headers=auth(admin_token))
    assert approved.status_code == 200, approved.text

    notices = client_notifications()
    assert [n["title"] for n in notices] == ["Deliverable ready to download"]
    assert notices[0]["kind"] == "deliverable" and notices[0]["request_id"] == request_id
