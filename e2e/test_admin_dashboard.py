import json

from utils import assert_no_browser_errors, fill_login


def _token(page, config, email, password):
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def _request(page, config, token, title):
    response = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        data=json.dumps({"service_type": "custom", "title": title,
                         "description": "Search and filter verification.", "request_data": {}}),
    )
    assert response.status == 200, response.text()
    return response.json()


def test_admin_queues_workflows_and_projects_can_be_searched(watched_page, config, client_account):
    page, errors = watched_page
    token = _token(page, config, client_account.email, client_account.password)
    first = _request(page, config, token, "Distinct search marker alpha")
    second = _request(page, config, token, "Distinct search marker beta")

    page.goto(config.base_url + "/admin/workflows", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password,
               config.base_url + "/admin/workflows")

    page.locator("#workflow-search").fill(first["public_id"])
    page.get_by_role("link", name=first["public_id"]).wait_for(state="visible", timeout=20_000)
    board = page.locator("table").inner_text()
    assert first["public_id"] in board, board
    assert second["public_id"] not in board, board

    page.locator("#workflow-queue").select_option("custom")
    page.get_by_role("link", name=first["public_id"]).wait_for(state="visible", timeout=20_000)
    assert first["public_id"] in page.locator("table").inner_text()

    page.goto(config.base_url + "/admin/custom-services", wait_until="networkidle")
    page.locator("#queue-search").fill(second["public_id"])
    page.get_by_role("link", name=second["public_id"]).wait_for(state="visible", timeout=20_000)
    assert page.get_by_role("link", name=first["public_id"]).count() == 0

    page.goto(config.base_url + "/admin/projects", wait_until="networkidle")
    page.get_by_label("Search projects").fill("Distinct search marker alpha")
    page.get_by_role("link", name=first["public_id"]).wait_for(state="visible", timeout=20_000)
    assert page.get_by_role("link", name=second["public_id"]).count() == 0

    page.get_by_role("link", name=first["public_id"]).click()
    page.get_by_label("Project status").wait_for(state="visible", timeout=20_000)
    stages = page.get_by_label("Project status").locator("option").all_text_contents()
    assert "Finished" in stages and "Completed" not in stages, stages
    assert page.get_by_label("Priority").is_visible()
    assert page.get_by_label("Deadline").is_visible()

    assert_no_browser_errors(errors)
