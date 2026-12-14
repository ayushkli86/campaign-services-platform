from utils import assert_no_browser_errors, fill_login

ADMIN_ROUTES = [
    "/admin/dashboard", "/admin/queues", "/admin/workflows", "/admin/video-queue",
    "/admin/social-media-queue", "/admin/advertising-queue", "/admin/photo-editing-queue",
    "/admin/graphic-design-queue", "/admin/custom-services", "/admin/sms-queue",
    "/admin/clients", "/admin/follow-ups", "/admin/staff", "/admin/projects",
    "/admin/messages", "/admin/revisions", "/admin/notifications", "/admin/contact-messages",
    "/admin/deliverables", "/admin/quotations", "/admin/invoices", "/admin/payments",
    "/admin/portfolio", "/admin/announcements", "/admin/content-management",
    "/admin/reports", "/admin/audit-logs", "/admin/settings",
    "/admin/settings/integrations", "/admin/settings/permissions",
]
CLIENT_ROUTES = [
    "/client/dashboard", "/client/profile", "/client/services", "/client/request-service",
    "/client/projects", "/client/messages", "/client/notifications", "/client/deliverables",
    "/client/quotations", "/client/invoices", "/client/payment-history", "/client/support",
]
PUBLIC_ROUTES = [
    "/", "/services", "/services/video-editing", "/portfolio", "/announcements",
    "/about", "/contact", "/pricing", "/login", "/register", "/verify-email",
    "/reset-password", "/privacy-policy", "/terms-and-conditions",
]
VIEWPORTS = [320, 390, 768, 1440]
PHONE_VIEWPORTS = [320, 360, 390, 430, 768, 1440]


def _assert_no_document_overflow(page, route: str, width: int) -> None:
    dimensions = page.evaluate("""() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
    })""")
    assert dimensions["document"] <= width + 2 and dimensions["body"] <= width + 2, (
        f"Horizontal document overflow at {route} / {width}px: {dimensions}"
    )


def _check_routes(page, base: str, routes: list[str], width: int) -> None:
    page.set_viewport_size({"width": width, "height": 900})
    for route in routes:
        page.goto(base + route, wait_until="domcontentloaded")
        page.locator("#root").wait_for(state="attached")
        page.wait_for_timeout(100)
        _assert_no_document_overflow(page, route, width)


def test_public_auth_admin_and_client_routes_fit_common_viewports(watched_page, config, client_account):
    page, errors = watched_page
    base = config.base_url

    for width in VIEWPORTS:
        _check_routes(page, base, PUBLIC_ROUTES, width)

    page.goto(base + "/login", wait_until="domcontentloaded")
    fill_login(page, config.admin_email, config.admin_password, base + "/admin/dashboard")
    for width in VIEWPORTS:
        _check_routes(page, base, ADMIN_ROUTES, width)

    page.goto(base + "/login", wait_until="domcontentloaded")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")
    for width in VIEWPORTS:
        _check_routes(page, base, CLIENT_ROUTES, width)

    assert_no_browser_errors(errors)


def test_public_routes_fit_phone_tablet_and_desktop_viewports(watched_page, config):
    page, errors = watched_page
    for width in PHONE_VIEWPORTS:
        _check_routes(page, config.base_url, PUBLIC_ROUTES, width)
    assert_no_browser_errors(errors)
