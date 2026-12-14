from playwright.sync_api import expect


PHONE_WIDTHS = (320, 360, 390, 430)
AUTH_ROUTES = ("/login", "/signup", "/reset-password")


def _assert_no_horizontal_overflow(page, width: int, route: str) -> None:
    dimensions = page.evaluate("""() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
    })""")
    assert dimensions["document"] <= width + 2 and dimensions["body"] <= width + 2, (
        f"Horizontal overflow on {route} at {width}px: {dimensions}"
    )


def test_auth_pages_fit_common_phone_widths(watched_page, config):
    page, errors = watched_page
    for width in PHONE_WIDTHS:
        page.set_viewport_size({"width": width, "height": 780})
        for route in AUTH_ROUTES:
            page.goto(config.base_url + route, wait_until="domcontentloaded")
            page.get_by_role("heading", level=1).wait_for(state="visible")
            page.locator("main form").first.wait_for(state="visible")
            _assert_no_horizontal_overflow(page, width, route)

            form_box = page.locator("main form").first.bounding_box()
            assert form_box is not None
            assert form_box["x"] >= 0 and form_box["x"] + form_box["width"] <= width + 2

    assert not errors, "Browser/API errors:\n" + "\n".join(errors)


def test_signup_password_visibility_and_minimum_length_on_mobile(watched_page, config):
    page, errors = watched_page
    page.set_viewport_size({"width": 360, "height": 780})
    page.goto(config.base_url + "/signup", wait_until="domcontentloaded")

    password = page.locator('input[name="password"]')
    expect(password).to_have_attribute("type", "password")
    page.get_by_role("button", name="Show password").click()
    expect(password).to_have_attribute("type", "text")
    page.get_by_role("button", name="Hide password").click()
    expect(password).to_have_attribute("type", "password")

    page.get_by_label("Full name").fill("Mobile Test")
    page.get_by_label("Email address").fill("mobile-test@example.com")
    password.fill("1234567")
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_text("Use at least 8 characters")).to_be_visible()
    assert page.url.endswith("/signup"), "Invalid password must not submit registration"
    assert not errors, "Browser/API errors:\n" + "\n".join(errors)