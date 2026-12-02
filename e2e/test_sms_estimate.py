import re

from utils import assert_no_browser_errors, fill_login


def test_sms_estimate_is_visible_before_and_after_submission(watched_page, browser, config, client_account):
    page, errors = watched_page
    base = config.base_url

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")

    page.goto(base + "/client/request-service?queue=sms", wait_until="networkidle")
    page.get_by_label("Campaign title").fill("E2E priced SMS campaign")
    page.get_by_label("Phone numbers").fill("9841234567\n9851234567")
    page.get_by_label("Message text").fill("नमस्ते विश्व काठमाडौं")
    page.get_by_label("Requested send time").fill("2026-12-10T09:30")

    page.get_by_role("button", name="Validate recipients").click()
    validation = page.get_by_role("region", name="Validation result")
    validation.wait_for(state="visible", timeout=20_000)
    text = validation.inner_text()
    assert "Nepali words" in text, text
    assert "Estimated total" in text and "NPR" in text, text
    assert "Total SMS credits" in text, text

    page.get_by_role("button", name="Submit SMS request").click()
    confirmation = page.get_by_role("region", name="Submission confirmation")
    confirmation.wait_for(state="visible", timeout=20_000)
    reference = re.search(r"SMS-[A-Z0-9]+", confirmation.inner_text())
    assert reference, confirmation.inner_text()

    submitted = page.get_by_role("region", name="Submitted SMS estimate")
    submitted.wait_for(state="visible", timeout=20_000)
    assert "Estimated total" in submitted.inner_text()
    assert "NPR" in submitted.inner_text()

    page.get_by_role("link", name="View request status").click()
    page.get_by_role("region", name="Submitted SMS estimate").wait_for(state="visible", timeout=20_000)
    assert reference.group(0) in page.locator("body").inner_text()

    # A fresh context keeps the client session from leaking into the admin check.
    admin_page = browser.new_page()
    admin_errors: list[str] = []
    admin_page.on("response", lambda response: admin_errors.append(
        f"api {response.status}: {response.url}"
    ) if "/api/" in response.url and response.status >= 400 else None)
    try:
        admin_page.goto(base + "/admin/sms-queue", wait_until="networkidle")
        fill_login(admin_page, config.admin_email, config.admin_password, base + "/admin/sms-queue")
        row = admin_page.locator("tr", has_text=reference.group(0))
        row.wait_for(state="visible", timeout=20_000)
        assert "NPR" in row.inner_text(), row.inner_text()
        row.get_by_role("button", name=re.compile(r"^#\d+$")).click()
        admin_estimate = admin_page.get_by_role("region", name="Submitted SMS estimate")
        admin_estimate.wait_for(state="visible", timeout=20_000)
        assert "Estimated total" in admin_estimate.inner_text()
        assert_no_browser_errors(admin_errors)
    finally:
        admin_page.close()

    assert_no_browser_errors(errors)
