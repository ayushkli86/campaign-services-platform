import json
import re

from utils import assert_no_browser_errors, fill_login


def _token(page, config, email, password):
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def test_client_360_activity_timeline_shows_request_communication_and_files(
    watched_page, config, client_account
):
    page, errors = watched_page
    client_token = _token(page, config, client_account.email, client_account.password)
    auth = {"Authorization": f"Bearer {client_token}"}
    created = page.request.post(
        config.api_url + "/client/requests",
        headers={**auth, "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom",
            "title": "E2E client activity timeline",
            "description": "Timeline verification request.",
            "request_data": {},
        }),
    )
    assert created.status == 200, created.text()
    request = created.json()

    message = page.request.post(
        config.api_url + "/client/messages",
        headers={**auth, "Content-Type": "application/json"},
        data=json.dumps({"request_id": request["id"], "body": "Timeline message marker."}),
    )
    assert message.status == 201, message.text()

    admin_token = _token(page, config, config.admin_email, config.admin_password)
    admin_auth = {"Authorization": f"Bearer {admin_token}"}
    upload = page.request.post(
        config.api_url + f"/admin/files?request_id={request['id']}&kind=deliverable",
        headers=admin_auth,
        multipart={"upload": {"name": "timeline-final.png", "mimeType": "image/png", "buffer": b"timeline-image"}},
    )
    assert upload.status == 201, upload.text()
    approved = page.request.post(
        config.api_url + f"/admin/files/{upload.json()['id']}/approve",
        headers=admin_auth,
    )
    assert approved.status == 200, approved.text()

    status = page.request.post(
        config.api_url + f"/admin/requests/{request['id']}/status",
        headers={**admin_auth, "Content-Type": "application/json"},
        data=json.dumps({"status": "working"}),
    )
    assert status.status == 200, status.text()

    client_id_response = page.request.get(config.api_url + "/auth/me", headers=auth)
    assert client_id_response.status == 200, client_id_response.text()
    follow_up = page.request.post(
        config.api_url + "/admin/follow-ups",
        headers={**admin_auth, "Content-Type": "application/json"},
        data=json.dumps({
            "client_id": client_id_response.json()["id"],
            "request_id": request["id"],
            "title": "E2E follow-up timeline marker",
        }),
    )
    assert follow_up.status == 201, follow_up.text()

    page.goto(config.base_url + "/admin/clients", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, config.base_url + "/admin/clients")
    client_row = page.get_by_role("row", name=re.compile(re.escape(client_account.email)))
    client_row.get_by_role("button", name="View overview").click()

    activity = page.get_by_role("region", name="Client activity")
    activity.wait_for(state="visible", timeout=20_000)
    content = activity.inner_text()
    for expected in (
        "Request created",
        "Project message",
        "Timeline message marker.",
        "Deliverable uploaded",
        "timeline-final.png",
        "Deliverable approved",
        "Request status changed",
        "Follow-up created",
        "E2E follow-up timeline marker",
    ):
        assert expected in content, f"Missing {expected!r} from client activity:\n{content}"

    assert_no_browser_errors(errors)
