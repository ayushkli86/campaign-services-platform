from utils import assert_no_browser_errors, fill_login

ADMIN_ROUTES = [
    "/admin/dashboard", "/admin/queues", "/admin/workflows", "/admin/video-queue",
    "/admin/social-media-queue", "/admin/advertising-queue", "/admin/photo-editing-queue",
    "/admin/graphic-design-queue", "/admin/custom-services", "/admin/sms-queue",
    "/admin/clients", "/admin/staff", "/admin/projects", "/admin/messages",
    "/admin/revisions", "/admin/notifications", "/admin/contact-messages",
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
    "/about", "/contact", "/pricing", "/privacy-policy", "/terms-and-conditions",
]


def _crawl(page, base: str, routes: list[str]) -> None:
    for route in routes:
        page.goto(base + route, wait_until="networkidle")
        page.wait_for_timeout(100)


def test_all_pages_have_no_browser_or_api_errors(watched_page, config, client_account):
    page, errors = watched_page
    base = config.base_url

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, base + "/admin/dashboard")
    _crawl(page, base, ADMIN_ROUTES)

    # An unconfigured SMS provider must be reported as disabled, never as a 502.
    if not config.sms_token_configured:
        page.goto(base + "/admin/settings/integrations", wait_until="networkidle")
        body = page.locator("body").inner_text()
        assert "Disabled" in body
        assert "token is not configured" in body

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")
    _crawl(page, base, CLIENT_ROUTES)
    _crawl(page, base, PUBLIC_ROUTES)

    assert_no_browser_errors(errors)
