from __future__ import annotations

import json
from pathlib import Path

from playwright.sync_api import expect

from utils import assert_no_browser_errors, fill_login


def _login_token(page, config, email: str, password: str) -> str:
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def _upload_file(page, kind: str, name: str, content: bytes) -> None:
    page.locator('input[type="file"]').set_input_files({
        "name": name,
        "mimeType": "text/plain",
        "buffer": content,
    })
    page.get_by_label("Kind").select_option(kind)
    button = page.locator("button").filter(has_text="Upload")
    with page.expect_response(
        lambda response: response.request.method == "POST"
        and "/admin/files?" in response.url
        and f"kind={kind}" in response.url
    ) as response_info:
        button.click()
    assert response_info.value.status == 201
    expect(page.locator('input[type="file"]')).to_have_value("", timeout=15_000)


def test_admin_uploads_and_approves_deliverable_client_downloads_only_approved_file(
    watched_page, config, client_account, tmp_path
):
    page, errors = watched_page
    client_token = _login_token(page, config, client_account.email, client_account.password)
    admin_token = _login_token(page, config, config.admin_email, config.admin_password)

    created = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {client_token}", "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom",
            "title": "E2E private file delivery",
            "description": "Verify draft privacy and approved download.",
            "request_data": {},
        }),
    )
    assert created.status == 200, created.text()
    request_id = created.json()["id"]
    base = config.base_url

    page.goto(base + f"/admin/projects/{request_id}", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, base + f"/admin/projects/{request_id}")

    _upload_file(page, "draft", "internal-draft.txt", b"Internal review only")
    _upload_file(page, "deliverable", "client-final.txt", b"Superseded deliverable version")
    _upload_file(page, "deliverable", "client-final.txt", b"Approved campaign deliverable content")

    stale_row = page.locator("tr").filter(has_text="client-final.txt").filter(has_text="v1")
    stale_row.wait_for(state="visible", timeout=15_000)
    stale_row.get_by_role("button", name="Approve", exact=True).click()
    with page.expect_response(
        lambda response: response.request.method == "POST" and response.url.endswith("/approve")
    ) as stale_approval:
        page.get_by_role("button", name="Approve deliverable", exact=True).click()
    assert stale_approval.value.status == 409
    expected_rejection_url = stale_approval.value.url
    errors[:] = [error for error in errors if expected_rejection_url not in error]
    page.get_by_text("A newer deliverable version must be approved instead", exact=True).wait_for(
        state="visible", timeout=15_000
    )

    page.goto(base + "/admin/deliverables", wait_until="networkidle")
    final_row = page.locator("tr").filter(has_text="client-final.txt").filter(has_text="v2")
    final_row.wait_for(state="visible", timeout=15_000)
    final_row.get_by_role("button", name="Approve", exact=True).click()
    page.get_by_role("button", name="Approve deliverable", exact=True).click()
    final_row.locator("td").nth(7).get_by_text("Approved", exact=True).wait_for(
        state="visible", timeout=15_000
    )

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")
    page.goto(base + f"/client/projects/{request_id}", wait_until="networkidle")

    assert page.locator("tr").filter(has_text="internal-draft.txt").count() == 0
    client_row = page.locator("tr").filter(has_text="client-final.txt")
    client_row.wait_for(state="visible", timeout=15_000)
    assert "v2" in client_row.inner_text()
    assert page.locator("tr").filter(has_text="client-final.txt").count() == 1
    with page.expect_download() as download_info:
        client_row.get_by_role("button", name="Download", exact=True).click()
    download = download_info.value
    assert download.suggested_filename == "client-final.txt"
    saved = tmp_path / download.suggested_filename
    download.save_as(saved)
    assert saved.read_bytes() == b"Approved campaign deliverable content"

    assert_no_browser_errors(errors)


def test_client_can_upload_multiple_source_files_and_reuse_the_file_chooser(
    watched_page, config, client_account
):
    page, errors = watched_page
    client_token = _login_token(page, config, client_account.email, client_account.password)
    created = page.request.post(
        config.api_url + "/client/requests",
        headers={"Authorization": f"Bearer {client_token}", "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom",
            "title": "E2E client source upload",
            "description": "Verify multi-file source upload and chooser reset.",
            "request_data": {},
        }),
    )
    assert created.status == 200, created.text()
    request_id = created.json()["id"]
    base = config.base_url

    page.goto(base + "/login", wait_until="networkidle")
    fill_login(page, client_account.email, client_account.password, base + "/client/dashboard")
    page.goto(base + f"/client/projects/{request_id}", wait_until="networkidle")

    chooser = page.locator('input[type="file"]')
    chooser.set_input_files([
        {"name": "source-a.txt", "mimeType": "text/plain", "buffer": b"Source A"},
        {"name": "source-b.txt", "mimeType": "text/plain", "buffer": b"Source B"},
    ])
    upload_button = page.get_by_role("button", name="Upload 2 file(s)", exact=True)
    with page.expect_response(
        lambda response: response.request.method == "POST"
        and "/client/files/bulk?" in response.url
    ) as first_upload:
        upload_button.click()
    assert first_upload.value.status == 201
    expect(page.locator('input[type="file"]')).to_have_value("", timeout=15_000)

    chooser = page.locator('input[type="file"]')
    chooser.set_input_files({
        "name": "source-a.txt",
        "mimeType": "text/plain",
        "buffer": b"Updated source A",
    })
    second_button = page.get_by_role("button", name="Upload 1 file(s)", exact=True)
    with page.expect_response(
        lambda response: response.request.method == "POST"
        and "/client/files/bulk?" in response.url
    ) as second_upload:
        second_button.click()
    assert second_upload.value.status == 201
    expect(page.locator('input[type="file"]')).to_have_value("", timeout=15_000)

    files = page.request.get(
        config.api_url + "/client/files",
        headers={"Authorization": f"Bearer {client_token}"},
        params={"request_id": request_id},
    )
    assert files.status == 200, files.text()
    names = [item["original_name"] for item in files.json()]
    assert names.count("source-a.txt") == 2
    assert names.count("source-b.txt") == 1
    assert_no_browser_errors(errors)
