import uuid

from utils import assert_no_browser_errors, cleanup_user, fill_login


def _token(page, config, email, password):
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def _create_request(page, config, client_token, title):
    response = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {client_token}"},
        data={
            "service_type": "custom",
            "title": title,
            "description": "Role-scoped access verification.",
            "request_data": {},
        },
    )
    assert response.status == 200, response.text()
    return response.json()


def _create_operator(page, config, admin_headers, role):
    suffix = uuid.uuid4().hex[:10]
    email = f"e2e-{role}-{suffix}@example.com"
    password = "Local-E2E-Password-2026!"
    response = page.request.post(
        config.api_url + "/admin/staff",
        headers=admin_headers,
        data={
            "name": f"E2E {role.title()}",
            "email": email,
            "password": password,
            "role": role,
        },
    )
    assert response.status == 201, response.text()
    return email, password, response.json()["id"]


def test_client_manager_and_staff_role_boundaries_in_api_and_browser(watched_page, config, client_account):
    page, errors = watched_page
    admin_token = _token(page, config, config.admin_email, config.admin_password)
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    client_token = _token(page, config, client_account.email, client_account.password)
    client_headers = {"Authorization": f"Bearer {client_token}"}

    manager_email = manager_password = staff_email = staff_password = None
    marker = uuid.uuid4().hex[:8]
    try:
        manager_email, manager_password, _ = _create_operator(page, config, admin_headers, "manager")
        staff_email, staff_password, staff_id = _create_operator(page, config, admin_headers, "staff")
        manager_token = _token(page, config, manager_email, manager_password)
        staff_token = _token(page, config, staff_email, staff_password)

        assigned_request = _create_request(page, config, client_token, f"E2E {marker} staff-owned request")
        unassigned_request = _create_request(page, config, client_token, f"E2E {marker} manager-only request")
        assigned = page.request.post(
            config.api_url + f"/admin/requests/{assigned_request['id']}/assign",
            headers=admin_headers,
            data={"staff_id": staff_id},
        )
        assert assigned.status == 200, assigned.text()

        staff_headers = {"Authorization": f"Bearer {staff_token}"}
        manager_headers = {"Authorization": f"Bearer {manager_token}"}

        staff_projects = page.request.get(config.api_url + "/admin/projects", headers=staff_headers)
        assert staff_projects.status == 200, staff_projects.text()
        assert [row["id"] for row in staff_projects.json()] == [assigned_request["id"]]
        staff_clients = page.request.get(config.api_url + "/admin/clients", headers=staff_headers)
        assert staff_clients.status == 200, staff_clients.text()
        assert any(row["email"] == client_account.email for row in staff_clients.json())
        assert page.request.get(config.api_url + "/admin/payments", headers=staff_headers).status == 403

        manager_projects = page.request.get(
            config.api_url + "/admin/projects", headers=manager_headers, params={"q": marker}
        )
        assert manager_projects.status == 200, manager_projects.text()
        assert {row["id"] for row in manager_projects.json()} == {
            assigned_request["id"], unassigned_request["id"]
        }
        assert page.request.get(config.api_url + "/admin/clients", headers=manager_headers).status == 200
        assert page.request.get(config.api_url + "/admin/payments", headers=manager_headers).status == 403

        assert page.request.get(config.api_url + "/admin/projects", headers=client_headers).status == 403
        client_projects = page.request.get(config.api_url + "/client/projects", headers=client_headers)
        assert client_projects.status == 200, client_projects.text()
        assert {row["id"] for row in client_projects.json()} == {
            assigned_request["id"], unassigned_request["id"]
        }
        assert page.request.get(config.api_url + "/admin/payments", headers=admin_headers).status == 200
        email_status = page.request.get(config.api_url + "/admin/email/status", headers=admin_headers)
        assert email_status.status == 200, email_status.text()
        assert "smtp_host" not in email_status.json() and "smtp_password" not in email_status.json()
        assert page.request.get(config.api_url + "/admin/email/status", headers=manager_headers).status == 403

        page.goto(config.base_url + "/admin/settings/integrations", wait_until="networkidle")
        fill_login(page, config.admin_email, config.admin_password, config.base_url + "/admin/settings/integrations")
        page.get_by_role("heading", name="Integrations").wait_for(state="visible")
        page.get_by_role("heading", name="Transactional email").wait_for(state="visible")
        page.evaluate("localStorage.clear(); sessionStorage.clear()")

        page.goto(config.base_url + "/admin/invoices", wait_until="networkidle")
        fill_login(page, manager_email, manager_password, config.base_url + "/admin/invoices")
        page.get_by_role("heading", name="Invoices").wait_for(state="visible")
        page.goto(config.base_url + "/admin/payments", wait_until="networkidle")
        page.wait_for_url("**/admin/dashboard")
        page.get_by_role("heading", name="Overview").wait_for(state="visible")

        page.evaluate("localStorage.clear(); sessionStorage.clear()")
        page.goto(config.base_url + "/admin/projects", wait_until="networkidle")
        fill_login(page, staff_email, staff_password, config.base_url + "/admin/projects")
        page.get_by_role("heading", name="Projects").wait_for(state="visible")
        page.goto(config.base_url + "/admin/payments", wait_until="networkidle")
        page.wait_for_url("**/admin/dashboard")

        page.evaluate("localStorage.clear(); sessionStorage.clear()")
        page.goto(config.base_url + "/admin/dashboard", wait_until="networkidle")
        fill_login(page, client_account.email, client_account.password, config.base_url + "/client/dashboard")
        page.get_by_role("heading", name="Dashboard").wait_for(state="visible")
        unexpected = [error for error in errors if not error.startswith("api 403:")]
        assert not unexpected, "Unexpected browser/API errors:\n" + "\n".join(unexpected)
    finally:
        for email in (manager_email, staff_email):
            if email:
                ok, error = cleanup_user(email)
                assert ok, f"E2E cleanup failed for {email}: {error}"
