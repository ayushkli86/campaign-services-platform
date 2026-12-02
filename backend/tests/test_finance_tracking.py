"""Money tracking: period reports, refunds in history, and client isolation."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import Invoice, Payment, Quotation, Refund, ServiceRequest
from conftest import TestSession, auth, clear_finance_records, engine, login, make_user, register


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


def test_operations_report_uses_canonical_grouped_statuses(client):
    _, admin_token, request_id = _parties(client)
    changed = client.post(
        f"/api/v1/admin/requests/{request_id}/status",
        headers=auth(admin_token),
        json={"status": "finished"},
    )
    assert changed.status_code == 200

    report = client.get(
        "/api/v1/admin/reports/operations?period=30d", headers=auth(admin_token)
    )
    assert report.status_code == 200, report.text
    data = report.json()
    assert data["total_requests"] >= 1
    assert data["completed"] >= 1
    assert data["by_status"].get("finished", 0) >= 1
    assert data["by_service"].get("custom", 0) >= 1


def test_manager_overview_does_not_disclose_financial_totals(client):
    _, admin_token, request_id = _parties(client)
    invoice = _invoice(client, admin_token, request_id, 3000)
    _pay(client, admin_token, invoice, 1000)
    _, manager_email, manager_password = make_user("manager")
    manager_token = login(client, manager_email, manager_password)

    manager_view = client.get("/api/v1/admin/overview?period=30d", headers=auth(manager_token))
    assert manager_view.status_code == 200
    assert manager_view.json()["payments_received_in_period"] == 0
    assert manager_view.json()["outstanding_invoices"] == 0

    admin_view = client.get("/api/v1/admin/overview?period=30d", headers=auth(admin_token))
    assert admin_view.status_code == 200
    assert admin_view.json()["payments_received_in_period"] == 1000
    assert admin_view.json()["outstanding_invoices"] == 2000


@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="PostgreSQL row-lock integration test")
def test_concurrent_payments_cannot_overpay_invoice(client):
    _, admin_token, request_id = _parties(client)
    invoice = _invoice(client, admin_token, request_id, 1000)

    def submit_payment(_):
        with TestClient(app) as concurrent_client:
            return concurrent_client.post(
                f"/api/v1/admin/invoices/{invoice['id']}/payments",
                headers=auth(admin_token),
                json={"invoice_id": invoice["id"], "amount": 700, "method": "manual"},
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(submit_payment, range(2)))

    assert sorted(response.status_code for response in responses) == [201, 400]
    with TestSession() as db:
        current = db.get(Invoice, invoice["id"])
        assert current.amount_paid == 700
        assert db.query(Payment).filter_by(invoice_id=invoice["id"]).count() == 1


@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="PostgreSQL row-lock integration test")
def test_concurrent_refunds_cannot_refund_payment_twice(client):
    _, admin_token, request_id = _parties(client)
    invoice = _invoice(client, admin_token, request_id, 1000)
    payment = _pay(client, admin_token, invoice, 1000)

    def submit_refund(_):
        with TestClient(app) as concurrent_client:
            return concurrent_client.post(
                f"/api/v1/admin/payments/{payment['id']}/refunds",
                headers=auth(admin_token),
                json={"amount": 700, "reason": "Concurrent refund test"},
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(submit_refund, range(2)))

    assert sorted(response.status_code for response in responses) == [201, 400]
    with TestSession() as db:
        current = db.get(Invoice, invoice["id"])
        assert current.amount_paid == 300
        assert db.query(Refund).filter_by(payment_id=payment["id"]).count() == 1


def test_report_rejects_unknown_or_incomplete_period_filters(client):
    _, admin_token, _ = _parties(client)
    headers = auth(admin_token)
    assert client.get("/api/v1/admin/reports/finance?period=everything", headers=headers).status_code == 422
    assert client.get("/api/v1/admin/reports/finance?period=custom&start=2026-01-01", headers=headers).status_code == 422
    assert client.get("/api/v1/admin/overview?period=custom&start=2026-01-01", headers=headers).status_code == 422


def test_custom_report_window_normalizes_offsets_and_rejects_bad_ranges(client):
    _, admin_token, _ = _parties(client)
    headers = auth(admin_token)
    valid = client.get(
        "/api/v1/admin/reports/finance?period=custom&start=2026-01-01T00:00:00%2B05:45&end=2026-01-31",
        headers=headers,
    )
    assert valid.status_code == 200, valid.text
    assert valid.json()["from"].startswith("2025-12-31T18:15:00")

    reversed_range = client.get(
        "/api/v1/admin/reports/finance?period=custom&start=2026-02-01&end=2026-01-01",
        headers=headers,
    )
    assert reversed_range.status_code == 422

    excessive = client.get(
        "/api/v1/admin/reports/finance?period=custom&start=2010-01-01&end=2026-01-01",
        headers=headers,
    )
    assert excessive.status_code == 422


def test_only_one_quotation_can_await_a_client_decision(client):
    _, admin_token, request_id = _parties(client)
    payload = {
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0,
        "tax": 0,
    }
    first = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json=payload)
    assert first.status_code == 201, first.text
    second = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json=payload)
    assert second.status_code == 409
    assert "already awaiting" in second.json()["detail"]


def test_quotation_decision_cannot_reopen_a_terminal_request(client):
    client_token, admin_token, request_id = _parties(client)
    created = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0,
        "tax": 0,
    })
    assert created.status_code == 201, created.text
    quotation_id = created.json()["id"]

    finished = client.post(
        f"/api/v1/admin/requests/{request_id}/status",
        headers=auth(admin_token),
        json={"status": "finished"},
    )
    assert finished.status_code == 200, finished.text

    accepted = client.post(f"/api/v1/client/quotations/{quotation_id}/accept", headers=auth(client_token))
    rejected = client.post(f"/api/v1/client/quotations/{quotation_id}/reject", headers=auth(client_token))
    assert accepted.status_code == 409
    assert rejected.status_code == 409
    with TestSession() as db:
        assert db.get(ServiceRequest, request_id).status == "finished"


def test_expired_quotation_cannot_be_accepted(client):
    client_token, admin_token, request_id = _parties(client)
    created = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0,
        "tax": 0,
    })
    assert created.status_code == 201, created.text
    with TestSession() as db:
        quotation = db.get(Quotation, created.json()["id"])
        quotation.valid_until = "2020-01-01"  # Simulate a legacy expired record.
        db.commit()
    response = client.post(
        f"/api/v1/client/quotations/{created.json()['id']}/accept",
        headers=auth(client_token),
    )
    assert response.status_code == 409
    assert "expired" in response.json()["detail"]


def test_quotation_validity_must_be_a_future_iso_date(client):
    _, admin_token, request_id = _parties(client)
    base = {
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0,
        "tax": 0,
    }
    malformed = client.post("/api/v1/admin/quotations", headers=auth(admin_token),
                            json={**base, "valid_until": "next Friday"})
    assert malformed.status_code == 422
    past = client.post("/api/v1/admin/quotations", headers=auth(admin_token),
                       json={**base, "valid_until": "2020-01-01"})
    assert past.status_code == 422


def test_legacy_and_itemized_quotation_flows_cannot_overlap(client):
    _, admin_token, request_id = _parties(client)
    itemized = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0,
        "tax": 0,
    })
    assert itemized.status_code == 201, itemized.text

    legacy = client.post(f"/api/v1/admin/requests/{request_id}/quote", headers=auth(admin_token),
                         json={"amount": 3000, "currency": "NPR"})
    assert legacy.status_code == 409


def test_itemized_quotation_cannot_replace_a_pending_legacy_quote(client):
    _, admin_token, request_id = _parties(client)
    legacy = client.post(f"/api/v1/admin/requests/{request_id}/quote", headers=auth(admin_token),
                         json={"amount": 3000, "currency": "NPR"})
    assert legacy.status_code == 200, legacy.text

    itemized = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Service fee", "quantity": 1, "unit_price": 3000}],
        "discount": 0,
        "tax": 0,
    })
    assert itemized.status_code == 409


def test_invoice_requires_accepted_quotation_and_prevents_duplicate_invoices(client):
    client_token, admin_token, request_id = _parties(client)
    quotation = client.post("/api/v1/admin/quotations", headers=auth(admin_token), json={
        "request_id": request_id,
        "items": [{"description": "Design work", "quantity": 1, "unit_price": 2500}],
    })
    assert quotation.status_code == 201, quotation.text
    quotation_id = quotation.json()["id"]
    invoice_body = {
        "request_id": request_id,
        "quotation_id": quotation_id,
        "items": [{"description": "Design work", "quantity": 1, "unit_price": 2500}],
    }

    premature = client.post("/api/v1/admin/invoices", headers=auth(admin_token), json=invoice_body)
    assert premature.status_code == 409

    accepted = client.post(f"/api/v1/client/quotations/{quotation_id}/accept", headers=auth(client_token))
    assert accepted.status_code == 200
    issued = client.post("/api/v1/admin/invoices", headers=auth(admin_token), json=invoice_body)
    assert issued.status_code == 201, issued.text

    duplicate = client.post("/api/v1/admin/invoices", headers=auth(admin_token), json=invoice_body)
    assert duplicate.status_code == 409


def test_financial_amounts_reject_excessive_discount_and_invalid_invoice_dates(client):
    _, admin_token, request_id = _parties(client)
    headers = auth(admin_token)
    base = {
        "request_id": request_id,
        "items": [{"description": "Work", "quantity": 1, "unit_price": 1000}],
    }
    excessive_discount = client.post("/api/v1/admin/invoices", headers=headers,
                                     json={**base, "discount": 1001})
    assert excessive_discount.status_code == 422

    invalid_date = client.post("/api/v1/admin/invoices", headers=headers,
                               json={**base, "issue_date": "tomorrow"})
    assert invalid_date.status_code == 422

    oversized_total = client.post("/api/v1/admin/invoices", headers=headers, json={
        "request_id": request_id,
        "items": [{"description": "Work", "quantity": 100000, "unit_price": 2000000000}],
    })
    assert oversized_total.status_code == 422


def test_invoice_revenue_by_service_respects_selected_reporting_period(client):
    _, admin_token, request_id = _parties(client)
    old_invoice = _invoice(client, admin_token, request_id, 5000)
    current_invoice = _invoice(client, admin_token, request_id, 1000)
    _backdate(Invoice, old_invoice["id"], 60)

    month = client.get("/api/v1/admin/reports/finance?period=30d", headers=auth(admin_token))
    assert month.status_code == 200, month.text
    month_data = month.json()
    assert month_data["revenue_by_service"].get("custom") == current_invoice["total"]
    assert month_data["invoice_count"] == 2

    quarter = client.get("/api/v1/admin/reports/finance?period=90d", headers=auth(admin_token))
    assert quarter.status_code == 200, quarter.text
    assert quarter.json()["revenue_by_service"].get("custom") == (
        old_invoice["total"] + current_invoice["total"]
    )


def test_finance_report_omits_zero_value_service_categories(client):
    _, admin_token, _ = _parties(client)
    report = client.get("/api/v1/admin/reports/finance?period=30d", headers=auth(admin_token))
    assert report.status_code == 200, report.text
    assert report.json()["revenue_by_service"] == {}


def test_custom_date_window_excludes_next_midnight_and_timestamp_end_is_exact(client):
    _, admin_token, request_id = _parties(client)
    invoice = _invoice(client, admin_token, request_id, 2200)
    with TestSession() as db:
        row = db.get(Invoice, invoice["id"])
        row.created_at = datetime(2026, 1, 2, 0, 0, 0)
        db.commit()

    report = client.get(
        "/api/v1/admin/reports/finance?period=custom&start=2026-01-01&end=2026-01-01",
        headers=auth(admin_token),
    )
    assert report.status_code == 200, report.text
    assert report.json()["revenue_by_service"] == {}

    from app.utils import window_bounds
    _, exact_end = window_bounds(
        "custom", "2026-01-01T00:00:00Z", "2026-01-01T12:00:00Z"
    )
    assert exact_end == datetime(2026, 1, 1, 12, 0, 0)
