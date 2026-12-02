import json
import re

from utils import assert_no_browser_errors, fill_login


def _token(page, config, email, password):
    response = page.request.post(
        config.api_url + "/auth/login",
        data={"email": email, "password": password},
    )
    assert response.status == 200, response.text()
    return response.json()["access_token"]


def test_accepted_quotation_can_be_invoiced_and_paid_from_admin_ui(watched_page, config, client_account):
    page, errors = watched_page
    client_token = _token(page, config, client_account.email, client_account.password)
    client_headers = {"Authorization": f"Bearer {client_token}"}
    admin_token = _token(page, config, config.admin_email, config.admin_password)
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    request_response = page.request.post(
        config.api_url + "/client/requests",
        headers={**client_headers, "Content-Type": "application/json"},
        data=json.dumps({
            "service_type": "custom",
            "title": "E2E quotation to invoice",
            "description": "Verify accepted quotation invoice flow.",
            "request_data": {},
        }),
    )
    assert request_response.status == 200, request_response.text()
    request_id = request_response.json()["id"]

    quotation_response = page.request.post(
        config.api_url + "/admin/quotations",
        headers={**admin_headers, "Content-Type": "application/json"},
        data=json.dumps({
            "request_id": request_id,
            "items": [{"description": "Campaign design package", "quantity": 2, "unit_price": 1500}],
            "discount": 500,
            "tax": 0,
        }),
    )
    assert quotation_response.status == 201, quotation_response.text()
    quotation = quotation_response.json()

    accepted = page.request.post(
        config.api_url + f"/client/quotations/{quotation['id']}/accept",
        headers=client_headers,
    )
    assert accepted.status == 200, accepted.text()

    page.goto(config.base_url + "/admin/invoices", wait_until="networkidle")
    fill_login(page, config.admin_email, config.admin_password, config.base_url + "/admin/invoices")
    page.get_by_role("button", name="New invoice").click()

    quotation_select = page.get_by_label("Accepted quotation (optional)")
    quotation_select.select_option(str(quotation["id"]))
    assert page.locator('select[name="request_id"]').input_value() == str(request_id)
    assert page.locator('input[name="items.0.description"]').input_value() == "Campaign design package"
    assert page.locator('input[name="items.0.quantity"]').input_value() == "2"
    assert page.locator('input[name="items.0.unit_price"]').input_value() == "1500"
    assert page.get_by_label("Discount").input_value() == "500"

    page.get_by_role("button", name="Issue invoice").click()
    page.get_by_text("Invoice issued to the client.", exact=True).wait_for(timeout=15_000)
    invoice_row = page.get_by_role("row", name=re.compile(r"INV-"))
    invoice_row.wait_for(state="visible", timeout=15_000)
    assert "NPR 2,500" in invoice_row.inner_text()

    payment_trigger = invoice_row.get_by_role("button", name="Record payment")
    payment_trigger.click()
    dialog = page.get_by_role("alertdialog", name="Record this payment?")
    dialog.wait_for(state="visible")
    close_button = dialog.get_by_role("button", name="Close dialog")
    assert close_button.evaluate("element => element === document.activeElement")

    # Hidden descendants must not become focus-trap boundaries.
    dialog.evaluate("""element => {
        const hiddenAction = document.createElement("button");
        hiddenAction.textContent = "Hidden action";
        hiddenAction.hidden = true;
        hiddenAction.dataset.e2eHiddenAction = "true";
        element.appendChild(hiddenAction);
    }""")
    page.keyboard.press("Shift+Tab")
    assert dialog.get_by_role("button", name="Record payment").evaluate(
        "element => element === document.activeElement"
    )
    page.keyboard.press("Tab")
    assert close_button.evaluate("element => element === document.activeElement")

    # Keyboard focus moved programmatically outside the dialog is pulled back in.
    page.evaluate("""() => {
        const outside = document.createElement("button");
        outside.id = "e2e-outside-dialog-focus";
        outside.textContent = "Outside dialog";
        document.body.appendChild(outside);
        outside.focus();
    }""")
    page.keyboard.press("Tab")
    assert close_button.evaluate("element => element === document.activeElement")
    page.locator("#e2e-outside-dialog-focus").evaluate("element => element.remove()")
    page.keyboard.press("Escape")
    dialog.wait_for(state="hidden")
    assert payment_trigger.evaluate("element => element === document.activeElement")

    payment_trigger.click()
    dialog.wait_for(state="visible")
    dialog.get_by_label("Amount").fill("2500")
    dialog.get_by_role("button", name="Record payment").click()
    page.get_by_text("Payment recorded.", exact=True).wait_for(timeout=15_000)
    assert "Paid" in invoice_row.inner_text()

    invoice_rows = page.request.get(config.api_url + "/admin/invoices", headers=admin_headers)
    assert invoice_rows.status == 200, invoice_rows.text()
    issued_invoice = next(row for row in invoice_rows.json() if row["request_id"] == request_id)
    payment_rows = page.request.get(config.api_url + "/admin/payments", headers=admin_headers)
    assert payment_rows.status == 200, payment_rows.text()
    payment = next(row for row in payment_rows.json() if row["invoice_id"] == issued_invoice["id"])
    page.goto(config.base_url + "/admin/payments", wait_until="networkidle")
    payment_row = page.get_by_role("row").filter(has_text=payment["public_id"])
    payment_row.wait_for(state="visible")
    payment_row.get_by_role("button", name="Refund").click()
    refund_dialog = page.get_by_role("alertdialog", name="Record a refund?")
    refund_dialog.wait_for(state="visible")
    refund_dialog.get_by_label("Refund amount").fill("9999999")
    refund_dialog.get_by_label("Reason").fill("E2E over-limit refund check")
    refund_dialog.get_by_role("button", name="Record refund").click()
    page.get_by_text("Refund exceeds remaining payment amount", exact=True).wait_for(timeout=15_000)
    assert refund_dialog.is_visible()
    assert refund_dialog.get_by_label("Reason").input_value() == "E2E over-limit refund check"

    refund_dialog.get_by_label("Refund amount").fill("500")
    refund_dialog.get_by_label("Reason").fill("E2E refund verification")
    refund_dialog.get_by_role("button", name="Record refund").click()
    page.get_by_text("Refund recorded.", exact=True).wait_for(timeout=15_000)
    refund_dialog.wait_for(state="hidden")

    client_invoices = page.request.get(config.api_url + "/client/invoices", headers=client_headers)
    assert client_invoices.status == 200, client_invoices.text()
    updated_invoice = next(row for row in client_invoices.json() if row["id"] == issued_invoice["id"])
    assert updated_invoice["balance"] == 500
    assert updated_invoice["status"] == "partial"
    client_payments = page.request.get(config.api_url + "/client/payments", headers=client_headers)
    assert client_payments.status == 200, client_payments.text()
    assert any(row["type"] == "refund" and row["amount"] == -500 for row in client_payments.json())
    expected_rejections = [error for error in errors if error.startswith("api 400:")]
    assert len(expected_rejections) == 1, errors
    unexpected = [error for error in errors if error not in expected_rejections]
    assert not unexpected, "Unexpected browser/API errors:\n" + "\n".join(unexpected)