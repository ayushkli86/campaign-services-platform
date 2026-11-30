from __future__ import annotations

import os
import uuid
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace

import pytest
from playwright.sync_api import sync_playwright

from utils import cleanup_user

ROOT = Path(__file__).resolve().parents[1]


def _env_file_values() -> dict[str, str]:
    values: dict[str, str] = {}
    path = ROOT / ".env"
    if not path.exists():
        return values
    for line in path.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.strip().split("=", 1)
            values[key] = value
    return values


@dataclass(frozen=True)
class E2EConfig:
    base_url: str
    api_url: str
    hidden_admin_path: str
    admin_email: str
    admin_password: str
    sms_token_configured: bool


@pytest.fixture(scope="session")
def config() -> E2EConfig:
    values = _env_file_values()
    admin_email = os.getenv("E2E_ADMIN_EMAIL") or os.getenv("ADMIN_EMAIL") or values.get("ADMIN_EMAIL")
    admin_password = os.getenv("E2E_ADMIN_PASSWORD") or os.getenv("ADMIN_PASSWORD") or values.get("ADMIN_PASSWORD")
    if not admin_email or not admin_password:
        pytest.fail("Set ADMIN_EMAIL/ADMIN_PASSWORD in .env, or E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD")

    hidden = os.getenv("E2E_HIDDEN_ADMIN_PATH") or os.getenv("VITE_ADMIN_PATH") or "/_console/ops-desk"
    hidden = "/" + hidden.strip("/") if hidden.strip("/") else "/"
    sms_token = os.getenv("AAKASH_SMS_AUTH_TOKEN") or values.get("AAKASH_SMS_AUTH_TOKEN", "")

    return E2EConfig(
        base_url=os.getenv("E2E_BASE_URL", "http://localhost:5173").rstrip("/"),
        api_url=os.getenv("E2E_API_URL", "http://localhost:8000/api/v1").rstrip("/"),
        hidden_admin_path=hidden,
        admin_email=admin_email,
        admin_password=admin_password,
        sms_token_configured=bool(sms_token),
    )


@pytest.fixture(scope="session")
def browser():
    executable = os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
    if not executable and Path("/usr/bin/chromium").exists():
        executable = "/usr/bin/chromium"
    launch_options: dict[str, object] = {"headless": True}
    if executable:
        launch_options["executable_path"] = executable
    with sync_playwright() as playwright:
        instance = playwright.chromium.launch(**launch_options)
        try:
            yield instance
        finally:
            instance.close()


@pytest.fixture
def watched_page(browser):
    page = browser.new_page()
    errors: list[str] = []

    def on_console(message) -> None:
        if message.type == "error" and "favicon" not in message.text and "Failed to load resource" not in message.text:
            errors.append(f"console: {message.text}")

    def on_page_error(error) -> None:
        errors.append(f"pageerror: {error}")

    def on_response(response) -> None:
        if "/api/" in response.url and response.status >= 400:
            errors.append(f"api {response.status}: {response.url}")

    page.on("console", on_console)
    page.on("pageerror", on_page_error)
    page.on("response", on_response)
    try:
        yield page, errors
    finally:
        page.close()


@pytest.fixture
def client_account(watched_page, config):
    page, _ = watched_page
    email = os.getenv("E2E_CLIENT_EMAIL")
    password = os.getenv("E2E_CLIENT_PASSWORD")
    if email and password:
        yield SimpleNamespace(email=email, password=password)
        return

    email = f"e2e-{uuid.uuid4().hex[:10]}@example.com"
    password = "E2E-Client-Password-123!"
    response = page.request.post(
        f"{config.api_url}/auth/register",
        data={"name": "E2E Client", "email": email, "password": password},
    )
    assert response.status == 200, response.text()
    try:
        yield SimpleNamespace(email=email, password=password)
    finally:
        ok, error = cleanup_user(email)
        assert ok, f"E2E cleanup failed for {email}: {error}"
