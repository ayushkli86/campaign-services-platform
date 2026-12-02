from utils import assert_no_browser_errors


def test_email_action_links_prefill_tokens_and_password_byte_limit_is_clear(watched_page, config):
    page, errors = watched_page

    page.goto(config.base_url + "/reset-password#token=reset-link-token", wait_until="networkidle")
    assert page.get_by_role("heading", name="Choose a new password").is_visible()
    assert page.get_by_label("Reset token").input_value() == "reset-link-token"
    page.get_by_label("New password").fill("न" * 25)
    page.get_by_role("button", name="Update password").click()
    page.get_by_text("Password must be 72 UTF-8 bytes or fewer", exact=True).wait_for(state="visible")

    page.goto(config.base_url + "/verify-email#token=verify-link-token", wait_until="networkidle")
    assert page.get_by_label("Verification token").input_value() == "verify-link-token"
    assert page.get_by_role("heading", name="Verify your email").is_visible()
    assert_no_browser_errors(errors)