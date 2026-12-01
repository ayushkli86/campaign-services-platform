"""Money tracking: period reports, refunds in history, and client isolation."""

from datetime import datetime, timedelta, timezone

import pytest

from app.models import Payment, Refund, ServiceRequest
from conftest import TestSession, auth, clear_finance_records, login, make_user, register


@pytest.fixture(autouse=True)
def _clean_books():
    """Reports aggregate globally, so start every test from an empty ledger."""
    clear_finance_records()
    yield


def _parties(client):
    email, password = register(client, "moneyclient")
    client_token = login(client, email, password)
    _, admin_email, admin_password = make_user("admin")
    admin_token = login(client, admin_email, admin_password)
    request_id = client.post("/api/v1/client/requests", headers=auth(client_token), json={
        "service_type": "custom", "title": "Money tracking",
        "description": "Verify amounts reconcile.", "request_data": {},
    }).json()["id"]
    return client_token, admin_token, request_id


def _invoice(client, admin_token, request_id, amount):
    response = client.post("/api/v1/admin/invoices", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Work", "quantity": 1, "unit_price": amount}],
        "discount": 0, "tax": 0,
    })
    assert response.status_code == 201, response.text
    return response.json()


def _pay(client, admin_token, invoice, amount):
    response = client.post(f"/api/v1/admin/invoices/{invoice['id']}/payments",
                           headers=auth(admin_token),
                           json={"invoice_id": invoice["id"], "amount": amount,
                                 "method": "manual", "reference": "TEST"})
    assert response.status_code == 201, response.text
    return response.json()


def _backdate(model, row_id, days):
    with TestSession() as db:
        row = db.get(model, row_id)
        row.created_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
        db.commit()


def test_report_scopes_payments_and_refunds_to_selected_period(client):
    client_token, admin_token, request_id = _parties(client)
    old_invoice = _invoice(client, admin_token, request_id, 5000)
    new_invoice = _invoice(client, admin_token, request_id, 1000)
    old_payment = _pay(client, admin_token, old_invoice, 5000)
    _pay(client, admin_token, new_invoice, 1000)
    refund = client.post(f"/api/v1/admin/payments/{old_payment['id']}/refunds",
                         headers=auth(admin_token), json={"amount": 500, "reason": "Old refund"})
    assert refund.status_code == 201, refund.text
    _backdate(Payment, old_payment["id"], 60)
    _backdate(Refund, refund.json()["id"], 60)

    month = client.get("/api/v1/admin/reports/finance?period=30d", headers=auth(admin_token)).json()
    assert month["payments_received"] == 1000
    assert month["refunds"] == 0
    assert month["net_received"] == 1000

    quarter = client.get("/api/v1/admin/reports/finance?period=90d", headers=auth(admin_token)).json()
    assert quarter["payments_received"] == 6000
    assert quarter["refunds"] == 500
    assert quarter["net_received"] == 5500


def test_90d_window_spans_ninety_days():
    from app.utils import window_bounds

    lo, hi = window_bounds("90d", None, None)
    assert 89 <= (hi - lo).days <= 90


def test_client_payment_history_shows_refunds_and_reconciles(client):
    client_token, admin_token, request_id = _parties(client)
    invoice = _invoice(client, admin_token, request_id, 2000)
    payment = _pay(client, admin_token, invoice, 2000)
    refund = client.post(f"/api/v1/admin/payments/{payment['id']}/refunds",
                         headers=auth(admin_token), json={"amount": 500, "reason": "Partial refund"})
    assert refund.status_code == 201, refund.text

    rows = client.get("/api/v1/client/payments", headers=auth(client_token)).json()
    assert len(rows) == 2
    assert any(row["type"] == "refund" and row["amount"] == -500 for row in rows)
    assert sum(row["amount"] for row in rows) == 1500
    current = client.get(f"/api/v1/client/invoices/{invoice['id']}", headers=auth(client_token)).json()
    assert current["amount_paid"] == sum(row["amount"] for row in rows)
    assert current["balance"] == 500


def test_staff_cannot_read_client_invoice_detail(client):
    client_token, admin_token, request_id = _parties(client)
    invoice = _invoice(client, admin_token, request_id, 100)
    _, staff_email, staff_password = make_user("staff")
    staff_token = login(client, staff_email, staff_password)
    assert client.get(f"/api/v1/client/invoices/{invoice['id']}",
                      headers=auth(staff_token)).status_code == 404


def test_rejected_quote_does_not_leave_stale_amount(client):
    client_token, admin_token, request_id = _parties(client)
    quote = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0, "tax": 0,
    }).json()
    project = client.get(f"/api/v1/client/projects/{request_id}", headers=auth(client_token)).json()
    assert project["quote_amount"] == 3000
    rejected = client.post(f"/api/v1/client/quotations/{quote['id']}/reject",
                           headers=auth(client_token))
    assert rejected.status_code == 200, rejected.text
    refreshed = client.get(f"/api/v1/client/projects/{request_id}", headers=auth(client_token)).json()
    assert not refreshed["quote_amount"]


def test_new_quotation_clears_old_approval(client):
    client_token, admin_token, request_id = _parties(client)
    quote = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0, "tax": 0,
    }).json()
    accepted = client.post(f"/api/v1/client/quotations/{quote['id']}/accept", headers=auth(client_token))
    assert accepted.status_code == 200, accepted.text
    with TestSession() as db:
        assert db.get(ServiceRequest, request_id).client_approved_quote is True

    replacement = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Revised fee", "quantity": 1, "unit_price": 2500}],
        "discount": 0, "tax": 0,
    })
    assert replacement.status_code == 201, replacement.text
    with TestSession() as db:
        assert db.get(ServiceRequest, request_id).client_approved_quote is False


def test_payment_body_must_match_invoice_in_path(client):
    client_token, admin_token, request_id = _parties(client)
    first = _invoice(client, admin_token, request_id, 1000)
    second = _invoice(client, admin_token, request_id, 2000)
    response = client.post(f"/api/v1/admin/invoices/{first['id']}/payments",
                           headers=auth(admin_token),
                           json={"invoice_id": second["id"], "amount": 100})
    assert response.status_code == 400
