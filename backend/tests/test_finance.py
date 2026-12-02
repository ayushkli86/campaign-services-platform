import pytest

from conftest import auth, clear_finance_records, login, make_user, register


@pytest.fixture(autouse=True)
def _clean_books():
    """Keep absolute finance totals independent of other test modules."""
    clear_finance_records()
    yield


def _setup(client):
    email, password = register(client, "financeclient")
    token = login(client, email, password)
    request_id = client.post("/api/v1/client/requests", headers=auth(token), json={
        "service_type": "custom", "title": "Finance test service",
        "description": "Testing the quotation and invoice flow.", "request_data": {},
    }).json()["id"]
    admin_email, admin_password = make_user("admin")[1:]
    return token, login(client, admin_email, admin_password), request_id


def test_quotation_invoice_partial_payment_refund_and_reports(client):
    client_token, admin_token, request_id = _setup(client)

    quote = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 2, "unit_price": 2500}],
        "discount": 500, "tax": 250, "notes": "NPR pricing.",
    })
    assert quote.status_code == 201, quote.text
    q = quote.json()
    assert (q["subtotal"], q["discount"], q["tax"], q["total"]) == (5000, 500, 250, 4750)

    accepted = client.post(f"/api/v1/client/quotations/{q['id']}/accept", headers=auth(client_token))
    assert accepted.status_code == 200, accepted.text

    invoice = client.post("/api/v1/admin/invoices", headers=auth(admin_token), json={
        "request_id": request_id, "quotation_id": q["id"],
        "items": [{"description": "Service fee", "quantity": 2, "unit_price": 2500}],
        "discount": 500, "tax": 250,
    })
    assert invoice.status_code == 201, invoice.text
    inv = invoice.json()
    assert inv["total"] == 4750 and inv["balance"] == 4750 and inv["status"] == "unpaid"

    admin_invoice = client.get("/api/v1/admin/invoices", headers=auth(admin_token)).json()
    admin_quotation = client.get("/api/v1/admin/quotations", headers=auth(admin_token)).json()
    assert next(row for row in admin_invoice if row["id"] == inv["id"])["client_name"]
    assert next(row for row in admin_quotation if row["id"] == q["id"])["client_name"]

    assert client.get(f"/api/v1/client/invoices/{inv['id']}", headers=auth(client_token)).json()["id"] == inv["id"]
    other_email, other_password = register(client, "otherfinance")
    other_token = login(client, other_email, other_password)
    assert client.get(f"/api/v1/client/invoices/{inv['id']}", headers=auth(other_token)).status_code == 404

    first = client.post(f"/api/v1/admin/invoices/{inv['id']}/payments", headers=auth(admin_token),
                        json={"invoice_id": inv["id"], "amount": 2000, "method": "manual",
                              "reference": "CASH-1", "note": ""})
    assert first.status_code == 201, first.text
    assert first.json()["status"] == "partial" and first.json()["balance"] == 2750

    too_much = client.post(f"/api/v1/admin/invoices/{inv['id']}/payments", headers=auth(admin_token),
                           json={"invoice_id": inv["id"], "amount": 9999})
    assert too_much.status_code == 400

    second = client.post(f"/api/v1/admin/invoices/{inv['id']}/payments", headers=auth(admin_token),
                         json={"invoice_id": inv["id"], "amount": 1000})
    assert second.json()["balance"] == 1750

    refund = client.post(f"/api/v1/admin/payments/{first.json()['id']}/refunds",
                         headers=auth(admin_token), json={"amount": 500, "reason": "Customer request"})
    assert refund.status_code == 201, refund.text
    refreshed = client.get(f"/api/v1/client/invoices/{inv['id']}", headers=auth(client_token)).json()
    assert refreshed["amount_paid"] == 2500 and refreshed["balance"] == 2250

    history = client.get("/api/v1/client/payments", headers=auth(client_token)).json()
    assert len(history) == 3
    assert any(row["type"] == "refund" and row["amount"] == -500 for row in history)
    assert sum(row["amount"] for row in history) == refreshed["amount_paid"]
    report = client.get("/api/v1/admin/reports/finance?period=30d", headers=auth(admin_token)).json()
    assert report["payments_received"] == 3000
    assert report["refunds"] == 500 and report["net_received"] == 2500
    assert report["outstanding"] >= 2250
    assert report["invoice_count"] >= 1
    assert report["invoices_truncated"] is False
    assert report["revenue_by_service"].get("custom", 0) >= 4750

    assert client.get("/api/v1/admin/reports/finance", headers=auth(client_token)).status_code == 403
