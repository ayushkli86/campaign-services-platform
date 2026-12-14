from utils import assert_no_browser_errors, fill_login


def test_public_mobile_navigation_supports_escape_focus_and_route_close(watched_page, config):
    page, errors = watched_page
    page.set_viewport_size({"width": 390, "height": 844})

    page.goto(config.base_url, wait_until="networkidle")
    public_toggle = page.get_by_role("button", name="Open menu")
    assert public_toggle.get_attribute("aria-expanded") == "false"
    original_overflow = page.locator("body").evaluate("(element) => element.style.overflow")
    public_toggle.click()
    public_nav = page.get_by_role("navigation", name="Mobile navigation")
    public_nav.wait_for(state="visible")
    assert page.get_by_role("button", name="Close menu").get_attribute("aria-expanded") == "true"
    assert page.evaluate("document.activeElement?.textContent?.trim()") == "Home"
    assert page.locator("body").evaluate("(element) => element.style.overflow") == "hidden"

    # Shift+Tab from the first item wraps to the last focusable control (the
    # language switcher follows the sign-in actions); Tab wraps back to Home.
    last_focusable = public_nav.locator(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ).last
    page.keyboard.press("Shift+Tab")
    assert page.evaluate("element => element === document.activeElement", last_focusable.element_handle())
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement?.textContent?.trim()") == "Home"

    page.keyboard.press("Escape")
    public_nav.wait_for(state="hidden")
    assert page.evaluate("document.activeElement?.getAttribute('aria-label')") == "Open menu"
    assert page.locator("body").evaluate("(element) => element.style.overflow") == original_overflow

    page.get_by_role("button", name="Open menu").click()
    public_nav.get_by_role("link", name="Services").click()
    page.wait_for_url("**/services")
    public_nav.wait_for(state="hidden")

    assert_no_browser_errors(errors)


def test_workspace_mobile_navigation_supports_escape_focus_and_route_close(watched_page, config):
    page, errors = watched_page
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(config.base_url + "/admin/dashboard", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, config.base_url + "/admin/dashboard")
    workspace_toggle = page.get_by_role("button", name="Open navigation")
    assert workspace_toggle.get_attribute("aria-expanded") == "false"
    workspace_toggle.click()
    workspace_nav = page.get_by_role("navigation", name="Operations center navigation")
    workspace_nav.wait_for(state="visible")
    assert page.evaluate("document.activeElement?.textContent?.trim()") == "Overview"

    # The drawer traps focus at both ends, including the sign-out action.
    page.keyboard.press("Shift+Tab")
    assert page.evaluate("document.activeElement?.textContent?.trim()") == "CampaignServices"
    page.keyboard.press("Shift+Tab")
    assert page.evaluate("document.activeElement?.textContent?.trim()") == "Sign out"
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement?.textContent?.trim()") == "CampaignServices"

    page.keyboard.press("Escape")
    workspace_nav.wait_for(state="hidden")
    assert workspace_toggle.get_attribute("aria-expanded") == "false"
    assert page.evaluate("document.activeElement?.getAttribute('aria-label')") == "Open navigation"

    workspace_toggle.click()
    workspace_nav.get_by_role("link", name="Invoices").click()
    page.wait_for_url("**/admin/invoices")
    workspace_nav.wait_for(state="hidden")
    assert_no_browser_errors(errors)