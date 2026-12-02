"""Phase 5: canonical queue views, search and filters for the admin dashboard."""

from conftest import auth, login, make_user, register


def _create(client, token, service_type, title):
    response = client.post(
        "/api/v1/client/requests",
        headers=auth(token),
        json={"service_type": service_type, "title": title,
              "description": "Detailed requirements for review.", "request_data": {}},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_queue_views_are_canonical_and_searchable(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    owner_email, owner_password = register(client, "queueowner")
    owner_token = login(client, owner_email, owner_password)
    other_email, other_password = register(client, "queueother")
    other_token = login(client, other_email, other_password)

    social = _create(client, owner_token, "social_media", "Launch graphics for spring campaign")
    ads = _create(client, other_token, "advertising", "Retargeting banner set")
    custom = _create(client, owner_token, "custom", "One-off illustration")

    rows = client.get("/api/v1/admin/queues/social_media", headers=auth(admin_token)).json()
    ids = {row["id"] for row in rows}
    assert {social["id"], ads["id"]} <= ids
    assert custom["id"] not in ids
    assert {row["queue_key"] for row in rows} == {"social_media"}
    assert any(row["client"] == "Test User" for row in rows)

    # Legacy service-type paths resolve to the same canonical queue view.
    legacy = client.get("/api/v1/admin/queues/advertising", headers=auth(admin_token)).json()
    assert {row["id"] for row in legacy} == ids

    by_reference = client.get("/api/v1/admin/queues/social_media", headers=auth(admin_token),
                              params={"q": social["public_id"]}).json()
    assert [row["id"] for row in by_reference] == [social["id"]]

    by_title = client.get("/api/v1/admin/queues/social_media", headers=auth(admin_token),
                          params={"q": "Retargeting"}).json()
    assert [row["id"] for row in by_title] == [ads["id"]]

    assert client.get("/api/v1/admin/queues/social_media", headers=auth(owner_token)).status_code in (403, 404)


def test_workflows_supports_search_and_queue_filter(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "boardsearch")
    token = login(client, email, password)

    video = _create(client, token, "video_editing", "Promo reel for spring launch")
    design = _create(client, token, "graphic_design", "Conference poster artwork")

    by_text = client.get("/api/v1/admin/workflows", headers=auth(admin_token),
                         params={"q": "Promo reel"}).json()
    assert [row["id"] for row in by_text] == [video["id"]]

    by_queue = client.get("/api/v1/admin/workflows", headers=auth(admin_token),
                          params={"queue_key": "design", "q": design["public_id"]}).json()
    assert [row["id"] for row in by_queue] == [design["id"]]

    by_status = client.get("/api/v1/admin/workflows", headers=auth(admin_token),
                           params={"status": "submitted", "queue_key": "video", "q": video["public_id"]}).json()
    assert [row["id"] for row in by_status] == [video["id"]]


def test_projects_search_and_detail_keep_internal_notes_admin_only(client):
    admin_id, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "projectsearch")
    token = login(client, email, password)

    created = _create(client, token, "custom", "Bespoke anniversary illustration")
    project_id = created["id"]
    client.post(f"/api/v1/admin/requests/{project_id}/notes", headers=auth(admin_token),
                json={"body": "Client prefers warm colours."})

    found = client.get("/api/v1/admin/projects", headers=auth(admin_token),
                       params={"q": "anniversary"}).json()
    assert [row["id"] for row in found] == [project_id]

    detail = client.get(f"/api/v1/admin/projects/{project_id}", headers=auth(admin_token))
    assert detail.status_code == 200, detail.text
    assert "warm colours" in detail.json()["internal_notes"]
    assert detail.json()["request_data"]["queue_key"] == "custom"

    client_detail = client.get(f"/api/v1/client/projects/{project_id}", headers=auth(token))
    assert client_detail.status_code == 200 and "internal_notes" not in client_detail.json()
