import json

from utils import assert_no_browser_errors, fill_login


def _token(page, config, email, password):
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def test_project_table_hides_secondary_columns_on_mobile_without_page_overflow(watched_page, config, client_account):
    page, errors = watched_page
    client_token = _token(page, config, client_account.email, client_account.password)
    created = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {client_token}", "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom",
            "title": "Responsive table check",
            "description": "Test responsive project list layout.",
            "request_data": {},
        }),
    )
    assert created.status == 200, created.text()

    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(config.base_url + "/admin/projects", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, config.base_url + "/admin/projects")
    table = page.get_by_role("table")
    table.wait_for(state="visible")
    assert page.get_by_role("columnheader", name="Reference").is_visible()
    assert page.get_by_role("columnheader", name="Title").is_visible()
    assert not page.get_by_role("columnheader", name="Service").is_visible()
    assert not page.get_by_role("columnheader", name="Queue").is_visible()
    assert page.locator(".cs-mobile-scroll-hint").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    page.set_viewport_size({"width": 1280, "height": 900})
    assert page.get_by_role("columnheader", name="Service").is_visible()
    assert page.get_by_role("columnheader", name="Queue").is_visible()
    assert_no_browser_errors(errors)
