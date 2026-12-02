from __future__ import annotations

import json

from utils import assert_no_browser_errors, fill_login


def _token(page, config, email: str, password: str) -> str:
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def _create_request(page, config, token: str, title: str) -> dict:
    response = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom",
            "title": title,
            "description": "End-to-end workflow verification.",
            "request_data": {},
        }),
    )
    assert response.status == 200, response.text()
    return response.json()


def test_client_can_accept_and_reject_itemized_quotations_in_portal(
    watched_page, config, client_account
):
    page, errors = watched_page
    client_token = _token(page, config, client_account.email, client_account.password)
    admin_token = _token(page, config, config.admin_email, config.admin_password)

    decisions = []
    for suffix, action in (("accept", "Accept"), ("reject", "Reject")):
        request = _create_request(page, config, client_token, f"E2E quotation {suffix}")
        response = page.request.post(
            config.api_url + "/admin/quotations",
            headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
            data=json.dumps({
                "request_id": request["id"],
                "items": [{"description": "Campaign service", "quantity": 1, "unit_price": 4200}],
                "discount": 200,
                "tax": 0,
                "valid_until": None,
                "notes": "Browser workflow test",
            }),
        )
        assert response.status == 201, response.text()
        decisions.append((response.json()["id"], response.json()["public_id"], action))

    base = config.base_url
    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")
    page.goto(base + "/client/quotations", wait_until="networkidle")

    for quotation_id, public_id, action in decisions:
        row = page.locator("tr").filter(has_text=public_id)
        row.wait_for(state="visible", timeout=20_000)
        row.get_by_role("button", name=action, exact=True).click()
        confirm_label = "Accept quotation" if action == "Accept" else "Reject quotation"
        page.get_by_role("button", name=confirm_label, exact=True).click()
        expected = "Accepted" if action == "Accept" else "Rejected"
        row.locator("td").nth(4).get_by_text(expected, exact=True).first.wait_for(state="visible", timeout=20_000)

        rows = page.request.get(
            config.api_url + "/client/quotations",
            headers={"Authorization": f"Bearer {client_token}"},
        )
        assert rows.status == 200, rows.text()
        stored = next(item for item in rows.json() if item["id"] == quotation_id)
        assert stored["status"] == expected.lower(), stored

    assert_no_browser_errors(errors)


def test_admin_can_complete_a_client_followup_in_the_ui(
    watched_page, config, client_account
):
    page, errors = watched_page
    client_token = _token(page, config, client_account.email, client_account.password)
    admin_token = _token(page, config, config.admin_email, config.admin_password)
    client_user = page.request.get(
        config.api_url + "/auth/me",
        headers={"Authorization": f"Bearer {client_token}"},
    )
    admin_user = page.request.get(
        config.api_url + "/auth/me",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert client_user.status == 200 and admin_user.status == 200

    request = _create_request(page, config, client_token, "E2E follow-up workflow")
    title = "E2E follow-up completion marker"
    created = page.request.post(
        config.api_url + "/admin/follow-ups",
        headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
        data=json.dumps({
            "client_id": client_user.json()["id"],
            "request_id": request["id"],
            "assigned_to": admin_user.json()["id"],
            "title": title,
            "notes": "Created for browser verification.",
            "priority": "high",
        }),
    )
    assert created.status == 201, created.text()

    base = config.base_url
    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, base + "/admin/dashboard")
    page.goto(base + "/admin/follow-ups", wait_until="networkidle")
    page.locator("#follow-up-status").select_option("all")

    row = page.locator("tr").filter(has_text=title)
    row.wait_for(state="visible", timeout=20_000)
    row.get_by_role("button", name="Complete", exact=True).click()
    page.get_by_label("Outcome").fill("Client confirmed the next campaign steps.")
    page.get_by_role("button", name="Mark completed", exact=True).click()
    row.get_by_text("Completed", exact=False).wait_for(state="visible", timeout=20_000)

    completed = page.request.get(
        config.api_url + "/admin/follow-ups",
        headers={"Authorization": f"Bearer {admin_token}"},
        params={"status": "completed"},
    )
    assert completed.status == 200, completed.text()
    stored = next(item for item in completed.json() if item["id"] == created.json()["id"])
    assert stored["status"] == "completed"
    assert stored["outcome"] == "Client confirmed the next campaign steps."

    assert_no_browser_errors(errors)
