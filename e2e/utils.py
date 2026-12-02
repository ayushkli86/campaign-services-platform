from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def fill_login(page, email: str, password: str, expected_url: str) -> None:
    """Submit the login form already loaded in the page."""
    page.locator('input[type="email"]').fill(email)
    page.locator('input[type="password"]').fill(password)
    page.get_by_role("button", name=re.compile(r"^Sign in$")).click()
    page.wait_for_url(re.compile(r"^" + re.escape(expected_url)), timeout=20_000)
    page.wait_for_load_state("networkidle")


def assert_no_browser_errors(errors: list[str]) -> None:
    assert not errors, "Browser/API errors:\n" + "\n".join(errors)


def cleanup_user(email: str) -> tuple[bool, str]:
    if os.getenv("E2E_CLEANUP", "1") != "1":
        return True, "cleanup disabled"

    safe_email = email.replace("'", "''")
    sql = f"""
    BEGIN;
    CREATE TEMP TABLE e2e_users AS SELECT id FROM users WHERE email = '{safe_email}';
    CREATE TEMP TABLE e2e_requests AS
      SELECT id FROM service_requests WHERE client_id IN (SELECT id FROM e2e_users);
    CREATE TEMP TABLE e2e_campaigns AS
      SELECT id FROM sms_campaigns WHERE request_id IN (SELECT id FROM e2e_requests);
    CREATE TEMP TABLE e2e_quotations AS
      SELECT id FROM quotations
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR client_id IN (SELECT id FROM e2e_users);
    CREATE TEMP TABLE e2e_invoices AS
      SELECT id FROM invoices
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR quotation_id IN (SELECT id FROM e2e_quotations)
         OR client_id IN (SELECT id FROM e2e_users);
    CREATE TEMP TABLE e2e_payments AS
      SELECT id FROM payments
      WHERE invoice_id IN (SELECT id FROM e2e_invoices)
         OR client_id IN (SELECT id FROM e2e_users);

    DELETE FROM refunds WHERE payment_id IN (SELECT id FROM e2e_payments);
    DELETE FROM follow_ups
      WHERE client_id IN (SELECT id FROM e2e_users)
         OR request_id IN (SELECT id FROM e2e_requests)
         OR assigned_to IN (SELECT id FROM e2e_users)
         OR created_by IN (SELECT id FROM e2e_users);
    DELETE FROM realtime_events
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR client_id IN (SELECT id FROM e2e_users)
         OR assigned_to IN (SELECT id FROM e2e_users)
         OR actor_id IN (SELECT id FROM e2e_users);
    DELETE FROM contact_messages
      WHERE converted_to_client_id IN (SELECT id FROM e2e_users)
         OR handled_by IN (SELECT id FROM e2e_users);
    DELETE FROM payments WHERE id IN (SELECT id FROM e2e_payments);
    DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM e2e_invoices);
    DELETE FROM invoices WHERE id IN (SELECT id FROM e2e_invoices);
    DELETE FROM quotation_items WHERE quotation_id IN (SELECT id FROM e2e_quotations);
    DELETE FROM quotations WHERE id IN (SELECT id FROM e2e_quotations);
    DELETE FROM sms_messages WHERE campaign_id IN (SELECT id FROM e2e_campaigns);
    DELETE FROM sms_campaigns WHERE id IN (SELECT id FROM e2e_campaigns);
    DELETE FROM download_logs
      WHERE attachment_id IN (
        SELECT id FROM attachments WHERE request_id IN (SELECT id FROM e2e_requests)
      ) OR user_id IN (SELECT id FROM e2e_users);
    DELETE FROM attachments
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR uploader_id IN (SELECT id FROM e2e_users)
         OR approved_by IN (SELECT id FROM e2e_users);
    DELETE FROM project_messages
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR sender_id IN (SELECT id FROM e2e_users);
    DELETE FROM deliverables
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR uploaded_by IN (SELECT id FROM e2e_users);
    DELETE FROM revisions
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR requested_by IN (SELECT id FROM e2e_users);
    DELETE FROM notifications
      WHERE request_id IN (SELECT id FROM e2e_requests)
         OR user_id IN (SELECT id FROM e2e_users);
    DELETE FROM audit_logs
      WHERE actor_id IN (SELECT id FROM e2e_users)
         OR (entity_type = 'service_request' AND entity_id IN (SELECT id FROM e2e_requests));
    DELETE FROM auth_tokens WHERE user_id IN (SELECT id FROM e2e_users);
    DELETE FROM user_profiles WHERE user_id IN (SELECT id FROM e2e_users);
    DELETE FROM service_requests WHERE id IN (SELECT id FROM e2e_requests);
    DELETE FROM users WHERE id IN (SELECT id FROM e2e_users);
    COMMIT;
    """
    command = [
        "docker", "compose", "exec", "-T",
        os.getenv("E2E_DB_SERVICE", "db"),
        "psql", "-U", os.getenv("E2E_DB_USER", "campaign"),
        "-d", os.getenv("E2E_DB_NAME", "campaign"),
        "-v", "ON_ERROR_STOP=1", "-c", sql,
    ]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True)
    if result.returncode != 0:
        return False, (result.stderr or result.stdout).strip()
    return True, ""
