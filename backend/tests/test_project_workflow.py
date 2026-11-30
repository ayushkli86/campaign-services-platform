from conftest import auth, login, make_user, register


def _request(client, token, title):
    response = client.post(
        "/api/v1/client/requests",
        headers=auth(token),
        json={"service_type": "graphic_design", "title": title,
              "description": "Please design two poster options.", "request_data": {}},
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_full_project_workflow_with_rbac(client):
    email, password = register(client, "workflowclient")
    client_token = login(client, email, password)
    request_id = _request(client, client_token, "Launch posters")

    admin_email, admin_password = make_user("admin")[1:]
    admin_token = login(client, admin_email, admin_password)

    staff_email = "workflow-staff@example.com"
    created = client.post("/api/v1/admin/staff", headers=auth(admin_token), json={
        "name": "Editor One", "email": staff_email,
        "password": "A-Strong-Test-Password-123!", "role": "staff",
        "phone": "", "service_types": "graphic_design",
    })
    assert created.status_code == 201, created.text
    staff_id = created.json()["id"]
    staff_token = login(client, staff_email, "A-Strong-Test-Password-123!")

    assigned = client.post(f"/api/v1/admin/requests/{request_id}/assign",
                           headers=auth(admin_token), json={"staff_id": staff_id})
    assert assigned.status_code == 200, assigned.text

    in_progress = client.post(f"/api/v1/admin/requests/{request_id}/status",
                              headers=auth(staff_token), json={"status": "in_progress"})
    assert in_progress.status_code == 200, in_progress.text
    assert client.post(f"/api/v1/admin/requests/{request_id}/status",
                       headers=auth(staff_token), json={"status": "completed"}).status_code == 403

    other_request = _request(client, client_token, "Not assigned")
    assert client.get(f"/api/v1/admin/projects/{other_request}", headers=auth(staff_token)).status_code == 404
    assert client.post(f"/api/v1/admin/requests/{other_request}/status",
                       headers=auth(staff_token), json={"status": "in_progress"}).status_code == 403

    quotation = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Poster design", "quantity": 2, "unit_price": 2500}],
        "discount": 500, "tax": 0, "notes": "Two concepts included.",
    })
    assert quotation.status_code == 201, quotation.text
    quote_id = quotation.json()["id"]
    assert client.post(f"/api/v1/client/quotations/{quote_id}/accept",
                       headers=auth(client_token)).status_code == 200
    assert client.post(f"/api/v1/client/quotations/{quote_id}/accept",
                       headers=auth(client_token)).status_code == 409

    revision = client.post(f"/api/v1/client/requests/{request_id}/revision",
                           headers=auth(client_token), json={"body": "Use a warmer colour palette."})
    assert revision.status_code == 201, revision.text
    revisions = client.get(f"/api/v1/client/requests/{request_id}/revisions",
                           headers=auth(client_token)).json()
    assert revisions and revisions[0]["resolved"] is False
    assert client.post(f"/api/v1/admin/revisions/{revisions[0]['id']}/resolve",
                       headers=auth(admin_token)).status_code == 200

    uploaded = client.post(f"/api/v1/admin/files?request_id={request_id}&kind=deliverable",
                           headers=auth(staff_token),
                           files={"upload": ("poster-final.png", b"final-image-bytes", "image/png")})
    assert uploaded.status_code == 201, uploaded.text
    attachment_id = uploaded.json()["id"]
    assert client.get("/api/v1/client/deliverables", headers=auth(client_token)).json() == []

    approved = client.post(f"/api/v1/admin/files/{attachment_id}/approve", headers=auth(admin_token))
    assert approved.status_code == 200, approved.text
    deliverables = client.get("/api/v1/client/deliverables", headers=auth(client_token)).json()
    assert [d["id"] for d in deliverables] == [attachment_id]

    completed = client.post(f"/api/v1/admin/requests/{request_id}/status",
                            headers=auth(admin_token), json={"status": "completed"})
    assert completed.status_code == 200
    assert client.get(f"/api/v1/client/projects/{request_id}",
                      headers=auth(client_token)).json()["status"] == "completed"

    actions = {a["action"] for a in client.get("/api/v1/admin/audit-logs",
                                              headers=auth(admin_token)).json()}
    assert {"quotation_created", "quotation_accepted", "revision_resolved",
            "deliverable_approved", "status_changed"}.issubset(actions)
