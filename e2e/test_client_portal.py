import re

from utils import assert_no_browser_errors, fill_login


def test_client_submission_stays_in_portal(watched_page, config, client_account):
    page, errors = watched_page
    base = config.base_url

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")

    page.goto(base + "/client/request-service", wait_until="networkidle")
    page.locator("select").first.select_option("advertising")
    page.locator("input:not([type])").first.fill("E2E portal confirmation")
    page.locator("textarea").first.fill("Confirm the client remains in the portal after submission.")
    page.get_by_role("button", name="Submit request").click()

    confirmation = page.get_by_role("region", name="Submission confirmation")
    confirmation.wait_for(state="visible", timeout=20_000)
    text = confirmation.inner_text()
    reference = re.search(r"REQ-[A-Z0-9]+", text)
    assert reference, text
    assert "routed to the operations team" in text.lower(), text
    assert "will not be taken to the admin panel" in text.lower(), text
    assert page.url.startswith(base + "/client/request-service"), page.url

    status_link = confirmation.get_by_role("link", name="View request status")
    href = status_link.get_attribute("href")
    assert re.match(r"^/client/projects/\d+$", href or ""), href

    token = page.evaluate("localStorage.getItem('access_token')")
    mine = page.request.get(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {token}"},
    ).json()
    row = next(item for item in mine if item.get("public_id") == reference.group(0))
    assert row["service_type"] == "advertising", row

    assert_no_browser_errors(errors)
