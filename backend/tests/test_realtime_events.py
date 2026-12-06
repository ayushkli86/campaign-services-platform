"""Polling event feed: authorization, versions and deduplication."""

from conftest import auth, login, make_user, register


SENSITIVE_KEYS = {"description", "request_data", "internal_notes", "storage_path", "token", "recipients"}


def _create(client, token, title="Live update test request"):
    response = client.post(
        "/api/v1/client/requests",
        headers=auth(token),
        json={"service_type": "video_editing", "title": title,
              "description": "Requirements that must never appear in an event.",
              "request_data": {"secret": "do-not-publish"}, "requested_deadline": ""},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _events(client, token, after=0):
    response = client.get("/api/v1/events", headers=auth(token), params={"after": after})
    assert response.status_code == 200, response.text
    return response.json()


def _cursor(client, token):
    response = client.get("/api/v1/events/cursor", headers=auth(token))
    assert response.status_code == 200, response.text
    return response.json()["cursor"]


def test_created_event_reaches_admin_but_not_client(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventowner")
    client_token = login(client, email, password)

    admin_before = _cursor(client, admin_token)
    client_before = _cursor(client, client_token)
    created = _create(client, client_token)

    admin_events = [e for e in _events(client, admin_token, admin_before)["events"]
                    if e["request_id"] == created["id"]]
    assert len(admin_events) == 1
    assert admin_events[0]["type"] == "request.created"
    assert admin_events[0]["payload"]["public_id"] == created["public_id"]

    client_events = [e for e in _events(client, client_token, client_before)["events"]
                     if e["request_id"] == created["id"]]
    assert client_events == []


def test_status_update_publishes_to_both_audiences_with_version(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventstatus")
    client_token = login(client, email, password)

    created = _create(client, client_token)
    admin_before = _cursor(client, admin_token)
    client_before = _cursor(client, client_token)

    response = client.post(
        f"/api/v1/admin/requests/{created['id']}/status",
        headers=auth(admin_token), json={"status": "working", "note": "internal only"},
    )
    assert response.status_code == 200, response.text

    for token, after in ((admin_token, admin_before), (client_token, client_before)):
        matches = [e for e in _events(client, token, after)["events"]
                   if e["request_id"] == created["id"]]
        assert len(matches) == 1
        event = matches[0]
        assert event["type"] == "request.status_updated"
        assert event["payload"]["status"] == "working"
        assert event["version"] == 2  # create bumped to 1, status change to 2
        assert not SENSITIVE_KEYS & event["payload"].keys()
        assert "internal only" not in str(event["payload"])


def test_client_isolation_and_staff_assignment_scope(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    owner_email, owner_password = register(client, "eventowner2")
    owner_token = login(client, owner_email, owner_password)
    other_email, other_password = register(client, "eventother2")
    other_token = login(client, other_email, other_password)
    _, assignee_email, assignee_password = make_user("staff")
    assignee_token = login(client, assignee_email, assignee_password)
    _, outsider_email, outsider_password = make_user("staff")
    outsider_token = login(client, outsider_email, outsider_password)

    created = _create(client, owner_token)
    owner_before = _cursor(client, owner_token)
    other_before = _cursor(client, other_token)
    assignee_before = _cursor(client, assignee_token)
    outsider_before = _cursor(client, outsider_token)

    staff_id = client.get("/api/v1/admin/queues/video", headers=auth(admin_token)).json()
    user_id = client.get("/api/v1/auth/me", headers=auth(assignee_token)).json()["id"]
    response = client.post(
        f"/api/v1/admin/requests/{created['id']}/assign",
        headers=auth(admin_token), json={"staff_id": user_id},
    )
    assert response.status_code == 200, response.text
    assert staff_id is not None

    assigned = [e for e in _events(client, assignee_token, assignee_before)["events"]
                if e["request_id"] == created["id"]]
    assert [e["type"] for e in assigned] == ["request.assigned"]

    assert [e for e in _events(client, outsider_token, outsider_before)["events"]
            if e["request_id"] == created["id"]] == []
    assert [e for e in _events(client, other_token, other_before)["events"]
            if e["request_id"] == created["id"]] == []
    assert [e for e in _events(client, owner_token, owner_before)["events"]
            if e["request_id"] == created["id"]] == []


def test_cursor_pagination_and_duplicate_prevention(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventcursor")
    client_token = login(client, email, password)

    before = _cursor(client, admin_token)
    request_ids = [_create(client, client_token, f"Cursor request {i}")["id"] for i in range(3)]

    first = _events(client, admin_token, before)
    assert first["cursor"] >= before
    assert all(e["id"] > before for e in first["events"])
    assert len({e["id"] for e in first["events"]}) == len(first["events"])

    # Polling again with the returned cursor never replays the same rows.
    second = _events(client, admin_token, first["cursor"])
    assert all(e["id"] > first["cursor"] for e in second["events"])
    assert not {e["id"] for e in first["events"]} & {e["id"] for e in second["events"]}
    assert {e["request_id"] for e in first["events"]} >= set(request_ids)


def test_event_feed_requires_authentication(client):
    response = client.get("/api/v1/events")
    assert response.status_code == 401
    response = client.get("/api/v1/events/cursor")
    assert response.status_code == 401


def test_admin_finish_sends_work_completed_notification_and_event(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventfinish")
    client_token = login(client, email, password)
    created = _create(client, client_token)

    started = client.post(
        f"/api/v1/admin/requests/{created['id']}/status",
        headers=auth(admin_token), json={"status": "working"},
    )
    assert started.status_code == 200, started.text
    before = _cursor(client, client_token)

    finished = client.post(
        f"/api/v1/admin/requests/{created['id']}/status",
        headers=auth(admin_token), json={"status": "finished"},
    )
    assert finished.status_code == 200, finished.text

    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    assert any(n["title"] == "Work completed" and n["request_id"] == created["id"]
               and n["kind"] == "completed" for n in notes)

    events = [e for e in _events(client, client_token, before)["events"]
              if e["request_id"] == created["id"]]
    assert [e["type"] for e in events] == ["request.completed"]
    assert events[0]["payload"]["status"] == "finished"


def test_admin_plan_decision_publishes_event_and_notifies_client(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventplan")
    client_token = login(client, email, password)
    created = _create(client, client_token)
    before = _cursor(client, client_token)

    response = client.post(
        f"/api/v1/admin/requests/{created['id']}/plan",
        headers=auth(admin_token), json={"priority": "high", "deadline": "2026-12-31"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["priority"] == "high"

    events = [e for e in _events(client, client_token, before)["events"]
              if e["request_id"] == created["id"]]
    assert [e["type"] for e in events] == ["request.plan_updated"]

    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    assert any(n["title"] == "Request plan updated" for n in notes)


def test_admin_finance_decisions_publish_events(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventfinance")
    client_token = login(client, email, password)
    created = _create(client, client_token)
    before = _cursor(client, client_token)

    invoice = client.post("/api/v1/admin/invoices", headers=auth(admin_token), json={
        "request_id": created["id"],
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 1000}],
    })
    assert invoice.status_code == 201, invoice.text
    payment = client.post(
        f"/api/v1/admin/invoices/{invoice.json()['id']}/payments",
        headers=auth(admin_token), json={"invoice_id": invoice.json()["id"], "amount": 500},
    )
    assert payment.status_code == 201, payment.text

    events = [e for e in _events(client, client_token, before)["events"]
              if e["request_id"] == created["id"]]
    assert [e["type"] for e in events] == ["request.finance_updated"] * 2
    assert not SENSITIVE_KEYS & events[0]["payload"].keys()


def test_admin_campaign_approval_publishes_event_and_notifies_client(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventcampaign")
    client_token = login(client, email, password)

    submitted = client.post("/api/v1/client/sms-requests", headers=auth(client_token), json={
        "title": "Live campaign update", "description": "No recipient data in events.",
        "message_text": "Hello from the test suite",
        "recipients": ["9841234567", "9851234567"],
    })
    assert submitted.status_code == 200, submitted.text
    queue = client.get("/api/v1/admin/sms-queue", headers=auth(admin_token)).json()
    campaign_id = next(c["id"] for c in reversed(queue)
                       if c["request_id"] == submitted.json()["request_id"])
    before = _cursor(client, client_token)

    approved = client.post(f"/api/v1/admin/sms-campaigns/{campaign_id}/approve",
                           headers=auth(admin_token))
    assert approved.status_code == 200, approved.text

    events = [e for e in _events(client, client_token, before)["events"]
              if e["request_id"] == submitted.json()["request_id"]]
    assert [e["type"] for e in events] == ["campaign.status_updated"]
    # Campaign statuses must not be rewritten as request stages ("approved" != "working").
    assert events[0]["payload"]["status"] == "approved"
    assert "recipients" not in events[0]["payload"]

    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    assert any(n["title"] == "Campaign approved" for n in notes)


def test_deliverable_upload_notifies_staff_but_not_client_before_approval(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventfile")
    client_token = login(client, email, password)
    created = _create(client, client_token)
    client_before = _cursor(client, client_token)
    admin_before = _cursor(client, admin_token)

    uploaded = client.post(
        f"/api/v1/admin/files?request_id={created['id']}&kind=deliverable",
        headers=auth(admin_token),
        files={"upload": ("final-report.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")},
    )
    assert uploaded.status_code == 201, uploaded.text

    # Unapproved deliverables are filtered out of every client file list, so
    # announcing them on the client channel would point at a file the client
    # cannot open. Only staff hear about the upload.
    events = [e for e in _events(client, client_token, client_before)["events"]
              if e["request_id"] == created["id"]]
    assert events == []
    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    assert not any("final-report.pdf" in n["body"] for n in notes)

    admin_events = [e for e in _events(client, admin_token, admin_before)["events"]
                    if e["request_id"] == created["id"]]
    assert [e["type"] for e in admin_events] == ["file.ready"]
    assert admin_events[0]["payload"]["filename"] == "final-report.pdf"
    assert admin_events[0]["payload"]["file_kind"] == "deliverable"
    assert not SENSITIVE_KEYS & admin_events[0]["payload"].keys()


def test_deliverable_approval_notifies_client_to_download(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventapprove")
    client_token = login(client, email, password)
    created = _create(client, client_token)
    uploaded = client.post(
        f"/api/v1/admin/files?request_id={created['id']}&kind=deliverable",
        headers=auth(admin_token),
        files={"upload": ("approved.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")},
    )
    assert uploaded.status_code == 201, uploaded.text
    before = _cursor(client, client_token)

    approved = client.post(f"/api/v1/admin/files/{uploaded.json()['id']}/approve",
                           headers=auth(admin_token))
    assert approved.status_code == 200, approved.text

    events = [e for e in _events(client, client_token, before)["events"]
              if e["request_id"] == created["id"]]
    assert [e["type"] for e in events] == ["file.ready"]
    assert events[0]["payload"]["filename"] == "approved.pdf"

    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    assert any(n["title"] == "Deliverable ready to download"
               and "download" in n["body"].lower() for n in notes)


def test_completion_notice_tells_client_to_download(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventdone")
    client_token = login(client, email, password)
    created = _create(client, client_token)

    finished = client.post(
        f"/api/v1/admin/requests/{created['id']}/status",
        headers=auth(admin_token), json={"status": "finished"},
    )
    assert finished.status_code == 200, finished.text

    notes = client.get("/api/v1/client/notifications", headers=auth(client_token)).json()
    completed = [n for n in notes if n["title"] == "Work completed"]
    assert completed and "download" in completed[0]["body"].lower()


def test_client_message_refreshes_admin_without_revealing_body(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventmsgclient")
    client_token = login(client, email, password)
    created = _create(client, client_token)
    before = _cursor(client, admin_token)

    sent = client.post("/api/v1/client/messages", headers=auth(client_token), json={
        "request_id": created["id"], "body": "Private client question that must not be published",
    })
    assert sent.status_code == 201, sent.text

    events = [e for e in _events(client, admin_token, before)["events"]
              if e["request_id"] == created["id"]]
    assert [e["type"] for e in events] == ["message.created"]
    assert events[0]["payload"]["actor"] == sent.json()["sender"]["name"]
    assert "Private client question" not in str(events[0]["payload"])


def test_admin_message_refreshes_client_without_revealing_body(client):
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    email, password = register(client, "eventmsgadmin")
    client_token = login(client, email, password)
    created = _create(client, client_token)
    before = _cursor(client, client_token)

    sent = client.post("/api/v1/admin/messages", headers=auth(admin_token), json={
        "request_id": created["id"], "body": "Confidential staff reply that must not be published",
    })
    assert sent.status_code == 201, sent.text

    events = [e for e in _events(client, client_token, before)["events"]
              if e["request_id"] == created["id"]]
    assert [e["type"] for e in events] == ["message.created"]
    assert "Confidential staff reply" not in str(events[0]["payload"])
