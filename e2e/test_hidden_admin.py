import re

from utils import assert_no_browser_errors, fill_login


def test_hidden_admin_entry_navigation_and_workflows(watched_page, config):
    page, errors = watched_page
    base = config.base_url
    hidden = config.hidden_admin_path

    # An unauthenticated deep link must land on login and remember its destination.
    page.goto(base + hidden, wait_until="networkidle")
    assert "/login" in page.url, page.url
    fill_login(page, config.admin_email, config.admin_password, base + hidden + "/dashboard")

    # Sidebar links and direct deep links stay under the hidden base.
    reports = page.get_by_role("link", name="Reports", exact=True)
    assert reports.get_attribute("href") == hidden + "/reports", reports.get_attribute("href")
    reports.click()
    page.wait_for_url(re.compile(r"^" + re.escape(base + hidden + "/reports")), timeout=15_000)
    page.goto(base + hidden + "/audit-logs", wait_until="networkidle")
    assert page.url.startswith(base + hidden + "/audit-logs"), page.url

    # The Workflows board loads real API data.
    workflow_statuses: list[int] = []
    page.on(
        "response",
        lambda response: workflow_statuses.append(response.status)
        if "/api/v1/admin/workflows" in response.url else None,
    )
    page.goto(base + hidden + "/workflows", wait_until="networkidle")
    page.reload(wait_until="networkidle")
    body = page.locator("body").inner_text()
    assert "Workflows" in body
    assert "routed queue" in body.lower(), body
    assert workflow_statuses and all(status == 200 for status in workflow_statuses), workflow_statuses

    # No in-page admin link may leak the ordinary /admin base while hidden.
    leaked = page.locator('main a[href^="/admin"]')
    assert leaked.count() == 0, leaked.evaluate_all("els => els.map(e => e.getAttribute('href'))")
    first_request = page.locator('main a[href*="/projects/"]').first
    if first_request.count():
        workflows_url = page.url
        first_request.click()
        page.wait_for_load_state("networkidle")
        assert page.url.startswith(base + hidden + "/projects/"), page.url
        page.go_back(wait_until="networkidle")
        assert page.url == workflows_url, page.url

    # Operators opening a client URL are redirected into the admin request view.
    page.goto(base + "/client/projects/1", wait_until="networkidle")
    assert page.url.startswith(base + "/admin/projects/1"), page.url

    # The familiar admin entry and public site still work.
    page.goto(base + "/admin/reports", wait_until="networkidle")
    assert page.url.startswith(base + "/admin/reports"), page.url
    page.goto(base + "/", wait_until="networkidle")
    assert page.url.rstrip("/") == base, page.url

    assert_no_browser_errors(errors)
