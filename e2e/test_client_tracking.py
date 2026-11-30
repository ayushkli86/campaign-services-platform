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


def _create_request(page, config, token):
    response = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom", "title": "E2E live tracking",
            "description": "Client tracking verification.", "request_data": {},
        }),
    )
    assert response.status == 200, response.text()
    return response.json()


def test_client_sees_status_changes_without_reloading(watched_page, config, client_account):
    page, errors = watched_page
    base = config.base_url
    client_token = _token(page, config, client_account.email, client_account.password)
    created = _create_request(page, config, client_token)

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")
    page.goto(base + f"/client/projects/{created['id']}", wait_until="networkidle")
    timeline = page.get_by_role("region", name="Status timeline")
    timeline.wait_for(state="visible", timeout=20_000)
    assert "No status changes yet" in timeline.inner_text(), timeline.inner_text()

    admin_token = _token(page, config, config.admin_email, config.admin_password)
    changed = page.request.post(
        config.api_url + f"/admin/requests/{created['id']}/status",
        headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
        data=json.dumps({"status": "working"}),
    )
    assert changed.status == 200, changed.text()

    # No reload: the client view must pick up the new shared status by polling.
    page.wait_for_function(
        """() => document.querySelector('[aria-label="Status timeline"]')?.innerText.includes('Working')""",
        timeout=40_000,
    )
    assert re.search(r"Working", page.locator("body").inner_text())

    page.goto(base + "/client/notifications", wait_until="networkidle")
    note = page.locator("article", has_text="Status updated: Working")
    note.wait_for(state="visible", timeout=20_000)
    assert "View request" in note.inner_text(), note.inner_text()
    assert created["public_id"] in note.inner_text(), note.inner_text()

    assert_no_browser_errors(errors)
