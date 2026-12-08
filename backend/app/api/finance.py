import uuid
import html
from datetime import date, datetime, timezone
from urllib.parse import urljoin

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, func, case
from sqlalchemy.orm import Session, selectinload

from app.audit import record
from app.catalog import canonical_status
from app.db import get_db
from app.events import publish
from app.models import (Invoice, InvoiceItem, Payment, Quotation, QuotationItem,
                        Refund, ServiceRequest, User)
from app.config import settings
from app.email_delivery import EmailDeliveryError, email_is_configured, send_transactional_email
from app.schemas import (InvoiceIn, PaymentIn, QuotationIn, RefundIn)
from app.security import current_user, require_roles
from app.utils import money, notify, window_bounds
from app.workflow_states import TERMINAL_STAGES

router = APIRouter(prefix="/api/v1")

MANAGE = ("admin", "super_admin", "manager")
FINANCE = ("admin", "super_admin")


class InvoiceEmailIn(BaseModel):
    note: str = Field(default="", max_length=2000)


def _quotation_out(q, client_name: str | None = None):
    return {"id": q.id, "public_id": q.public_id, "request_id": q.request_id,
            "client_id": q.client_id, "client_name": client_name, "status": q.status, "currency": q.currency,
            "subtotal": q.subtotal, "discount": q.discount, "tax": q.tax, "total": q.total,
            "valid_until": q.valid_until, "notes": q.notes,
            "items": [{"description": i.description, "quantity": i.quantity,
                       "unit_price": i.unit_price, "line_total": i.line_total} for i in q.items],
            "created_at": q.created_at, "decided_at": q.decided_at}


def _invoice_out(i, client_name: str | None = None):
    return {"id": i.id, "public_id": i.public_id, "request_id": i.request_id,
            "quotation_id": i.quotation_id, "client_id": i.client_id, "client_name": client_name, "currency": i.currency,
            "subtotal": i.subtotal, "discount": i.discount, "tax": i.tax, "total": i.total,
            "amount_paid": i.amount_paid, "balance": max(0, i.total - i.amount_paid),
            "issue_date": i.issue_date, "due_date": i.due_date, "status": i.status,
            "items": [{"description": x.description, "quantity": x.quantity,
                       "unit_price": x.unit_price, "line_total": x.line_total} for x in i.items],
            "created_at": i.created_at}


@router.post("/admin/quotations", status_code=201)
def create_quotation(data: QuotationIn, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == data.request_id).with_for_update()
    )
    if not req:
        raise HTTPException(404, "Request not found")
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot receive a quotation")
    pending = db.scalar(select(Quotation.id).where(
        Quotation.request_id == req.id, Quotation.status == "sent"
    ).limit(1))
    if pending is not None:
        raise HTTPException(409, "A quotation is already awaiting the client decision")
    if canonical_status(req.status) == "client_review" and req.quote_amount is not None and not req.client_approved_quote:
        raise HTTPException(409, "A request already has a quote awaiting the client decision")
    previous_status = req.status
    subtotal, discount, tax, total = money(data.items, data.discount, data.tax)
    q = Quotation(public_id="QT-" + uuid.uuid4().hex[:10].upper(), request_id=req.id,
                  client_id=req.client_id, created_by=user.id, status="sent", currency="NPR",
                  subtotal=subtotal, discount=discount, tax=tax, total=total,
                  valid_until=data.valid_until, notes=data.notes)
    db.add(q)
    db.flush()
    for item in data.items:
        db.add(QuotationItem(quotation_id=q.id, description=item.description,
                             quantity=item.quantity, unit_price=item.unit_price,
                             line_total=item.quantity * item.unit_price))
    req.status = "client_review"
    req.quote_amount, req.quote_currency = total, "NPR"
    # A replacement quotation must be decided on its own merits.
    req.client_approved_quote = False
    record(db, user, "quotation_created", "quotation", q.id, previous_status, "client_review")
    notify(db, req.client_id, "Quotation ready", f"Quotation {q.public_id} is awaiting your approval.",
           kind="quotation", request_id=req.id)
    publish(db, req, "request.status_updated", user,
            audiences=("client", "admin"), status=req.status)
    db.commit()
    db.refresh(q)
    return _quotation_out(q)


@router.get("/admin/quotations")
def admin_quotations(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                     db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    query = select(Quotation, User.name).options(selectinload(Quotation.items)).join(
        User, Quotation.client_id == User.id
    )
    if user.role == "staff":
        query = query.join(ServiceRequest, Quotation.request_id == ServiceRequest.id).where(
            ServiceRequest.assigned_to == user.id)
    rows = db.execute(query.order_by(Quotation.created_at.desc(), Quotation.id.desc())
                      .offset(skip).limit(limit)).all()
    return [_quotation_out(quotation, client_name) for quotation, client_name in rows]


@router.get("/client/quotations")
def client_quotations(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(
        select(Quotation).options(selectinload(Quotation.items))
        .where(Quotation.client_id == user.id)
        .order_by(Quotation.created_at.desc(), Quotation.id.desc()).limit(500)
    ).all()
    return [_quotation_out(q) for q in rows]


@router.post("/client/quotations/{quotation_id}/accept")
def accept_quotation(quotation_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    quotation_ref = db.get(Quotation, quotation_id)
    if not quotation_ref or quotation_ref.client_id != user.id:
        raise HTTPException(404, "Quotation not found")
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == quotation_ref.request_id).with_for_update()
    )
    q = db.scalar(select(Quotation).where(Quotation.id == quotation_id).with_for_update())
    if not q or q.client_id != user.id or not req:
        raise HTTPException(404, "Quotation not found")
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A quotation cannot be accepted after the request is finished or closed")
    if q.status != "sent":
        raise HTTPException(409, "Quotation is not awaiting a decision")
    if q.valid_until:
        try:
            if date.fromisoformat(q.valid_until) < datetime.now(timezone.utc).date():
                raise HTTPException(409, "This quotation has expired")
        except ValueError:
            raise HTTPException(409, "This quotation has an invalid expiry date")
    q.status, q.decided_at = "accepted", datetime.now(timezone.utc)
    req.status, req.client_approved_quote = "working", True
    record(db, user, "quotation_accepted", "quotation", q.id, "sent", "accepted")
    notify(db, q.created_by, "Quotation accepted", f"{q.public_id} was accepted by the client.",
           kind="quotation", request_id=req.id)
    publish(db, req, "request.status_updated", user, audiences=("admin",), status=req.status)
    db.commit()
    return {"status": "accepted", "request_status": "working"}


@router.post("/client/quotations/{quotation_id}/reject")
def reject_quotation(quotation_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    quotation_ref = db.get(Quotation, quotation_id)
    if not quotation_ref or quotation_ref.client_id != user.id:
        raise HTTPException(404, "Quotation not found")
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == quotation_ref.request_id).with_for_update()
    )
    q = db.scalar(select(Quotation).where(Quotation.id == quotation_id).with_for_update())
    if not q or q.client_id != user.id or not req:
        raise HTTPException(404, "Quotation not found")
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A quotation cannot be rejected after the request is finished or closed")
    if q.status != "sent":
        raise HTTPException(409, "Quotation is not awaiting a decision")
    q.status, q.decided_at = "rejected", datetime.now(timezone.utc)
    req.status = "awaiting_quote"
    req.quote_amount = None
    req.client_approved_quote = False
    record(db, user, "quotation_rejected", "quotation", q.id, "sent", "rejected")
    publish(db, req, "request.status_updated", user, audiences=("admin",), status=req.status)
    db.commit()
    return {"status": "rejected"}


@router.post("/admin/invoices", status_code=201)
def create_invoice(data: InvoiceIn, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(*FINANCE))):
    # Serialize invoice creation per request. This also makes the pending- and
    # duplicate-quotation checks safe when two finance users submit together.
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == data.request_id).with_for_update()
    )
    if not req:
        raise HTTPException(404, "Request not found")
    if data.quotation_id:
        q = db.scalar(
            select(Quotation).where(Quotation.id == data.quotation_id).with_for_update()
        )
        if not q or q.request_id != req.id:
            raise HTTPException(400, "Quotation does not belong to this request")
        if q.client_id != req.client_id or q.status != "accepted":
            raise HTTPException(409, "Only an accepted quotation can be invoiced")
        existing_invoice = db.scalar(
            select(Invoice.id).where(Invoice.quotation_id == q.id).limit(1)
        )
        if existing_invoice is not None:
            raise HTTPException(409, "An invoice has already been issued for this quotation")
    subtotal, discount, tax, total = money(data.items, data.discount, data.tax)
    inv = Invoice(public_id="INV-" + uuid.uuid4().hex[:10].upper(), request_id=req.id,
                  quotation_id=data.quotation_id, client_id=req.client_id, currency="NPR",
                  subtotal=subtotal, discount=discount, tax=tax, total=total,
                  issue_date=data.issue_date or datetime.now(timezone.utc).date().isoformat(),
                  due_date=data.due_date, status="unpaid")
    db.add(inv)
    db.flush()
    for item in data.items:
        db.add(InvoiceItem(invoice_id=inv.id, description=item.description, quantity=item.quantity,
                           unit_price=item.unit_price, line_total=item.quantity * item.unit_price))
    record(db, user, "invoice_created", "invoice", inv.id, "", inv.public_id)
    notify(db, req.client_id, "Invoice issued", f"Invoice {inv.public_id} totals NPR {total}.",
           kind="invoice", request_id=req.id)
    publish(db, req, "request.finance_updated", user, audiences=("client", "admin"))
    db.commit()
    db.refresh(inv)
    return _invoice_out(inv)


def _visible_invoices(db, user):
    query = select(Invoice)
    return query.where(Invoice.client_id == user.id) if user.role == "client" else query


@router.get("/admin/invoices")
def admin_invoices(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                   db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    rows = db.execute(
        select(Invoice, User.name).options(selectinload(Invoice.items))
        .join(User, Invoice.client_id == User.id)
        .order_by(Invoice.created_at.desc(), Invoice.id.desc()).offset(skip).limit(limit)
    ).all()
    return [_invoice_out(invoice, client_name) for invoice, client_name in rows]


@router.post("/admin/invoices/{invoice_id}/email")
def email_invoice(invoice_id: int, data: InvoiceEmailIn, db: Session = Depends(get_db),
                  user: User = Depends(require_roles(*FINANCE))):
    """Send a customer their secure portal invoice link using configured SMTP."""
    if not email_is_configured():
        raise HTTPException(503, "Email delivery is not configured yet")
    invoice = db.scalar(
        select(Invoice).options(selectinload(Invoice.items)).where(Invoice.id == invoice_id)
    )
    if not invoice:
        raise HTTPException(404, "Invoice not found")
    client = db.get(User, invoice.client_id)
    if not client or not client.is_active or not client.email:
        raise HTTPException(409, "The client does not have an active email address")

    invoice_url = urljoin(
        settings.public_app_url.rstrip("/") + "/",
        f"client/invoices/{invoice.id}",
    )
    balance = max(0, invoice.total - invoice.amount_paid)
    greeting = f"Hello {client.name},"
    note = data.note.strip()
    text_parts = [
        greeting,
        "Your invoice is ready in Communication Portal.",
        f"Invoice: {invoice.public_id}",
        f"Total: {invoice.currency} {invoice.total:,.0f}",
        f"Amount paid: {invoice.currency} {invoice.amount_paid:,.0f}",
        f"Outstanding balance: {invoice.currency} {balance:,.0f}",
        f"Due date: {invoice.due_date or 'Not specified'}",
        "",
        f"View your invoice securely: {invoice_url}",
        "Sign in to Communication Portal to review the invoice and available payment instructions. If you need help, reply to this email.",
    ]
    if note:
        text_parts.extend(["", "Message from our team:", note])
    safe_url = html.escape(invoice_url, quote=True)
    item_rows = "".join(
        "<tr>"
        f"<td style='padding:9px 12px;border-bottom:1px solid #e8edf2'>{html.escape(item.description)}</td>"
        f"<td style='padding:9px 12px;border-bottom:1px solid #e8edf2;text-align:right'>{item.quantity}</td>"
        f"<td style='padding:9px 12px;border-bottom:1px solid #e8edf2;text-align:right'>{invoice.currency} {item.line_total:,.0f}</td>"
        "</tr>"
        for item in invoice.items
    )
    html_note = (
        f"<div style='margin-top:20px;padding:14px;background:#f4f7f5;border-radius:10px'>"
        f"<strong>Message from our team</strong><p>{html.escape(note).replace(chr(10), '<br>')}</p></div>"
        if note else ""
    )
    html_body = (
        "<div style='margin:0;background:#f5f7f8;padding:28px 12px;font-family:Arial,sans-serif;color:#17211c'>"
        "<div style='max-width:620px;margin:auto;background:#fff;border:1px solid #e5ebe7;border-radius:16px;overflow:hidden'>"
        "<div style='padding:24px 28px;background:#123c2b;color:#fff'><div style='font-size:12px;letter-spacing:1.5px;text-transform:uppercase;opacity:.8'>Communication Portal</div>"
        "<h1 style='margin:10px 0 0;font-size:24px'>Your invoice is ready</h1></div>"
        f"<div style='padding:28px'><p>{html.escape(greeting)}</p><p>Your invoice is ready to review securely in your portal.</p>"
        f"<div style='padding:16px;background:#f4f7f5;border-radius:12px'><div style='font-size:12px;color:#617168'>INVOICE</div>"
        f"<div style='font-size:20px;font-weight:700;margin:4px 0 14px'>{html.escape(invoice.public_id)}</div>"
        f"<div style='display:flex;justify-content:space-between;margin:6px 0'><span>Total</span><strong>{invoice.currency} {invoice.total:,.0f}</strong></div>"
        f"<div style='display:flex;justify-content:space-between;margin:6px 0'><span>Paid</span><strong>{invoice.currency} {invoice.amount_paid:,.0f}</strong></div>"
        f"<div style='display:flex;justify-content:space-between;margin:6px 0'><span>Outstanding</span><strong>{invoice.currency} {balance:,.0f}</strong></div>"
        f"<div style='margin-top:8px;color:#617168;font-size:13px'>Due date: {html.escape(invoice.due_date or 'Not specified')}</div></div>"
        f"<h2 style='font-size:15px;margin:24px 0 8px'>Invoice items</h2><table style='width:100%;border-collapse:collapse;font-size:13px'>"
        "<thead><tr><th style='text-align:left;padding:9px 12px;background:#f7f9f8'>Description</th><th style='text-align:right;padding:9px 12px;background:#f7f9f8'>Qty</th><th style='text-align:right;padding:9px 12px;background:#f7f9f8'>Amount</th></tr></thead>"
        f"<tbody>{item_rows}</tbody></table>{html_note}"
        f"<p style='margin:24px 0'><a href='{safe_url}' style='display:inline-block;background:#176b45;color:#fff;text-decoration:none;padding:13px 20px;border-radius:9px;font-weight:700'>View invoice and payment instructions</a></p>"
        "<p style='font-size:13px;color:#617168'>Sign in to Communication Portal to review the invoice and available payment instructions. Reply to this email if you need assistance.</p>"
        "</div><div style='padding:16px 28px;background:#f8faf9;color:#718078;font-size:11px'>This is an automated service email from Communication Portal.</div></div></div>"
    )
    try:
        send_transactional_email(
            client.email,
            f"Your invoice {invoice.public_id} is ready",
            "\n".join(text_parts),
            html_body,
        )
    except EmailDeliveryError:
        raise HTTPException(502, "Email could not be sent. Check the mail configuration and try again.")

    record(db, user, "invoice_email_sent", "invoice", invoice.id, "", client.email)
    db.commit()
    return {"sent": True, "invoice_id": invoice.id, "recipient": client.email}


@router.get("/client/invoices")
def client_invoices(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(
        select(Invoice).options(selectinload(Invoice.items))
        .where(Invoice.client_id == user.id)
        .order_by(Invoice.created_at.desc(), Invoice.id.desc()).limit(500)
    ).all()
    return [_invoice_out(i) for i in rows]


@router.get("/client/invoices/{invoice_id}")
def client_invoice(invoice_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    inv = db.get(Invoice, invoice_id)
    if not inv or user.role != "client" or inv.client_id != user.id:
        raise HTTPException(404, "Invoice not found")
    return _invoice_out(inv)


@router.post("/admin/invoices/{invoice_id}/payments", status_code=201)
def record_payment(invoice_id: int, data: PaymentIn, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(*FINANCE))):
    if data.invoice_id != invoice_id:
        raise HTTPException(400, "Payment invoice_id must match the invoice in the path")
    inv = db.scalar(select(Invoice).where(Invoice.id == invoice_id).with_for_update())
    if not inv:
        raise HTTPException(404, "Invoice not found")
    balance = inv.total - inv.amount_paid
    if data.amount > balance:
        raise HTTPException(400, "Payment exceeds outstanding balance")
    p = Payment(public_id="PAY-" + uuid.uuid4().hex[:10].upper(), invoice_id=inv.id,
                client_id=inv.client_id, recorded_by=user.id, amount=data.amount,
                method=data.method, reference=data.reference, note=data.note)
    db.add(p)
    db.flush()
    inv.amount_paid += data.amount
    inv.status = "paid" if inv.amount_paid >= inv.total else "partial"
    record(db, user, "payment_recorded", "payment", p.id, inv.amount_paid - data.amount, inv.amount_paid)
    notify(db, inv.client_id, "Payment recorded", f"NPR {data.amount} recorded against {inv.public_id}.",
           kind="payment", request_id=inv.request_id)
    req = db.get(ServiceRequest, inv.request_id)
    if req:
        publish(db, req, "request.finance_updated", user, audiences=("client", "admin"))
    db.commit()
    return {"id": p.id, "public_id": p.public_id, "amount": p.amount,
            "amount_paid": inv.amount_paid, "balance": max(0, inv.total - inv.amount_paid),
            "status": inv.status}


@router.post("/admin/payments/{payment_id}/refunds", status_code=201)
def record_refund(payment_id: int, data: RefundIn, db: Session = Depends(get_db),
                  user: User = Depends(require_roles(*FINANCE))):
    p = db.scalar(select(Payment).where(Payment.id == payment_id).with_for_update())
    if not p:
        raise HTTPException(404, "Payment not found")
    inv = db.scalar(select(Invoice).where(Invoice.id == p.invoice_id).with_for_update())
    if not inv:
        raise HTTPException(404, "Invoice not found")
    already = db.scalar(select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.payment_id == p.id))
    if data.amount > p.amount - already:
        raise HTTPException(400, "Refund exceeds remaining payment amount")
    r = Refund(payment_id=p.id, amount=data.amount, reason=data.reason, recorded_by=user.id)
    db.add(r)
    db.flush()  # the audit row needs the generated primary key
    inv.amount_paid = max(0, inv.amount_paid - data.amount)
    inv.status = "unpaid" if inv.amount_paid == 0 else "partial"
    record(db, user, "refund_recorded", "refund", r.id, "", data.amount)
    req = db.get(ServiceRequest, inv.request_id)
    if req:
        notify(db, inv.client_id, "Refund recorded",
               f"A refund of NPR {data.amount} was recorded against {inv.public_id}.",
               kind="payment", request_id=req.id)
        publish(db, req, "request.finance_updated", user, audiences=("client", "admin"))
    db.commit()
    return {"id": r.id, "amount": r.amount, "invoice_status": inv.status}


@router.get("/admin/payments")
def admin_payments(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                   db: Session = Depends(get_db), user: User = Depends(require_roles(*FINANCE))):
    rows = db.scalars(select(Payment).order_by(Payment.created_at.desc()).offset(skip).limit(limit)).all()
    return [{"id": p.id, "public_id": p.public_id, "invoice_id": p.invoice_id,
             "amount": p.amount, "method": p.method, "reference": p.reference,
             "created_at": p.created_at} for p in rows]


@router.get("/client/payments")
def client_payments(db: Session = Depends(get_db), user: User = Depends(current_user)):
    payments = db.scalars(
        select(Payment).where(Payment.client_id == user.id)
        .order_by(Payment.created_at.desc(), Payment.id.desc()).limit(500)
    ).all()
    refunds = db.execute(
        select(Refund, Payment).join(Payment, Refund.payment_id == Payment.id)
        .where(Payment.client_id == user.id)
        .order_by(Refund.created_at.desc(), Refund.id.desc()).limit(500)
    ).all()
    rows = [
        {"type": "payment", "id": p.id, "public_id": p.public_id, "invoice_id": p.invoice_id,
         "amount": p.amount, "method": p.method, "reference": p.reference,
         "created_at": p.created_at}
        for p in payments
    ]
    rows += [
        {"type": "refund", "id": r.id, "public_id": f"REF-{r.id:06d}", "invoice_id": p.invoice_id,
         "amount": -r.amount, "method": "refund", "reference": r.reason,
         "created_at": r.created_at}
        for r, p in refunds
    ]
    rows.sort(key=lambda row: row["created_at"], reverse=True)
    return rows


@router.get("/admin/reports/finance")
def finance_report(period: str = "30d", start: str | None = None, end: str | None = None,
                   db: Session = Depends(get_db), user: User = Depends(require_roles(*FINANCE))):
    lo, hi = window_bounds(period, start, end)
    received = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0))
        .where(Payment.created_at >= lo, Payment.created_at < hi)
    ) or 0
    refunds = db.scalar(
        select(func.coalesce(func.sum(Refund.amount), 0))
        .where(Refund.created_at >= lo, Refund.created_at < hi)
    ) or 0
    outstanding = db.scalar(
        select(func.coalesce(func.sum(case(
            (Invoice.total > Invoice.amount_paid, Invoice.total - Invoice.amount_paid),
            else_=0,
        )), 0))
    ) or 0
    invoice_count = db.scalar(select(func.count()).select_from(Invoice)) or 0
    # Keep the legacy invoice summary useful without loading an unbounded table.
    invoices = db.scalars(
        select(Invoice).order_by(Invoice.created_at.desc(), Invoice.id.desc()).limit(500)
    ).all()
    invoice_rows = [
        {"invoice_id": inv.id, "public_id": inv.public_id, "client_id": inv.client_id,
         "total": inv.total, "amount_paid": inv.amount_paid,
         "balance": max(0, inv.total - inv.amount_paid), "status": inv.status}
        for inv in invoices
    ]
    service_rows = db.execute(
        select(ServiceRequest.service_type, func.sum(Invoice.total))
        .join(Invoice, Invoice.request_id == ServiceRequest.id)
        .where(Invoice.created_at >= lo, Invoice.created_at < hi)
        .group_by(ServiceRequest.service_type)
    ).all()
    by_service = {service: int(total or 0) for service, total in service_rows}
    return {"period": period, "from": lo.isoformat(), "to": hi.isoformat(),
            "payments_received": int(received), "refunds": int(refunds),
            "net_received": int(received) - int(refunds), "outstanding": int(outstanding),
            "invoices": invoice_rows, "invoice_count": invoice_count,
            "invoices_truncated": invoice_count > len(invoice_rows),
            "revenue_by_service": by_service}
