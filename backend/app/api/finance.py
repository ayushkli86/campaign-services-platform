import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.audit import record
from app.db import get_db
from app.events import publish
from app.models import (Invoice, InvoiceItem, Payment, Quotation, QuotationItem,
                        Refund, ServiceRequest, User)
from app.schemas import (InvoiceIn, PaymentIn, QuotationIn, RefundIn)
from app.security import current_user, require_roles
from app.utils import money, notify, window_bounds

router = APIRouter(prefix="/api/v1")

MANAGE = ("admin", "super_admin", "manager")
FINANCE = ("admin", "super_admin")


def _quotation_out(q):
    return {"id": q.id, "public_id": q.public_id, "request_id": q.request_id,
            "client_id": q.client_id, "status": q.status, "currency": q.currency,
            "subtotal": q.subtotal, "discount": q.discount, "tax": q.tax, "total": q.total,
            "valid_until": q.valid_until, "notes": q.notes,
            "items": [{"description": i.description, "quantity": i.quantity,
                       "unit_price": i.unit_price, "line_total": i.line_total} for i in q.items],
            "created_at": q.created_at, "decided_at": q.decided_at}


def _invoice_out(i):
    return {"id": i.id, "public_id": i.public_id, "request_id": i.request_id,
            "quotation_id": i.quotation_id, "client_id": i.client_id, "currency": i.currency,
            "subtotal": i.subtotal, "discount": i.discount, "tax": i.tax, "total": i.total,
            "amount_paid": i.amount_paid, "balance": max(0, i.total - i.amount_paid),
            "issue_date": i.issue_date, "due_date": i.due_date, "status": i.status,
            "items": [{"description": x.description, "quantity": x.quantity,
                       "unit_price": x.unit_price, "line_total": x.line_total} for x in i.items],
            "created_at": i.created_at}


@router.post("/admin/quotations", status_code=201)
def create_quotation(data: QuotationIn, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    req = db.get(ServiceRequest, data.request_id)
    if not req:
        raise HTTPException(404, "Request not found")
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
    record(db, user, "quotation_created", "quotation", q.id, req.status, "client_review")
    notify(db, req.client_id, "Quotation ready", f"Quotation {q.public_id} is awaiting your approval.",
           kind="quotation", request_id=req.id)
    publish(db, req, "request.status_updated", user,
            audiences=("client", "admin"), status=req.status)
    db.commit()
    db.refresh(q)
    return _quotation_out(q)


@router.get("/admin/quotations")
def admin_quotations(skip: int = 0, limit: int = Query(50, le=200),
                     db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    query = select(Quotation).order_by(Quotation.created_at.desc())
    if user.role == "staff":
        query = query.join(ServiceRequest, Quotation.request_id == ServiceRequest.id).where(
            ServiceRequest.assigned_to == user.id)
    rows = db.scalars(query.offset(skip).limit(limit)).all()
    return [_quotation_out(q) for q in rows]


@router.get("/client/quotations")
def client_quotations(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(select(Quotation).where(Quotation.client_id == user.id)
                      .order_by(Quotation.created_at.desc())).all()
    return [_quotation_out(q) for q in rows]


@router.post("/client/quotations/{quotation_id}/accept")
def accept_quotation(quotation_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.get(Quotation, quotation_id)
    if not q or q.client_id != user.id:
        raise HTTPException(404, "Quotation not found")
    if q.status != "sent":
        raise HTTPException(409, "Quotation is not awaiting a decision")
    q.status, q.decided_at = "accepted", datetime.now(timezone.utc)
    req = db.get(ServiceRequest, q.request_id)
    req.status, req.client_approved_quote = "working", True
    record(db, user, "quotation_accepted", "quotation", q.id, "sent", "accepted")
    notify(db, q.created_by, "Quotation accepted", f"{q.public_id} was accepted by the client.",
           kind="quotation", request_id=req.id)
    publish(db, req, "request.status_updated", user, audiences=("admin",), status=req.status)
    db.commit()
    return {"status": "accepted", "request_status": "working"}


@router.post("/client/quotations/{quotation_id}/reject")
def reject_quotation(quotation_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.get(Quotation, quotation_id)
    if not q or q.client_id != user.id:
        raise HTTPException(404, "Quotation not found")
    if q.status != "sent":
        raise HTTPException(409, "Quotation is not awaiting a decision")
    q.status, q.decided_at = "rejected", datetime.now(timezone.utc)
    req = db.get(ServiceRequest, q.request_id)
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
    req = db.get(ServiceRequest, data.request_id)
    if not req:
        raise HTTPException(404, "Request not found")
    if data.quotation_id:
        q = db.get(Quotation, data.quotation_id)
        if not q or q.request_id != req.id:
            raise HTTPException(400, "Quotation does not belong to this request")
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
def admin_invoices(skip: int = 0, limit: int = Query(50, le=200),
                   db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    rows = db.scalars(select(Invoice).order_by(Invoice.created_at.desc()).offset(skip).limit(limit)).all()
    return [_invoice_out(i) for i in rows]


@router.get("/client/invoices")
def client_invoices(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(select(Invoice).where(Invoice.client_id == user.id)
                      .order_by(Invoice.created_at.desc())).all()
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
    inv = db.get(Invoice, invoice_id)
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
    p = db.get(Payment, payment_id)
    if not p:
        raise HTTPException(404, "Payment not found")
    already = db.scalar(select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.payment_id == p.id))
    if data.amount > p.amount - already:
        raise HTTPException(400, "Refund exceeds remaining payment amount")
    r = Refund(payment_id=p.id, amount=data.amount, reason=data.reason, recorded_by=user.id)
    db.add(r)
    db.flush()  # the audit row needs the generated primary key
    inv = db.get(Invoice, p.invoice_id)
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
def admin_payments(skip: int = 0, limit: int = Query(50, le=200),
                   db: Session = Depends(get_db), user: User = Depends(require_roles(*FINANCE))):
    rows = db.scalars(select(Payment).order_by(Payment.created_at.desc()).offset(skip).limit(limit)).all()
    return [{"id": p.id, "public_id": p.public_id, "invoice_id": p.invoice_id,
             "amount": p.amount, "method": p.method, "reference": p.reference,
             "created_at": p.created_at} for p in rows]


@router.get("/client/payments")
def client_payments(db: Session = Depends(get_db), user: User = Depends(current_user)):
    payments = db.scalars(select(Payment).where(Payment.client_id == user.id)).all()
    refunds = db.execute(
        select(Refund, Payment).join(Payment, Refund.payment_id == Payment.id)
        .where(Payment.client_id == user.id)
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
    payments = db.scalars(select(Payment).where(Payment.created_at >= lo, Payment.created_at <= hi)).all()
    invoices = db.scalars(select(Invoice)).all()
    refunds = db.scalar(select(func.coalesce(func.sum(Refund.amount), 0))
                        .where(Refund.created_at >= lo, Refund.created_at <= hi)) or 0
    received = sum(p.amount for p in payments)
    rows = []
    for inv in invoices:
        rows.append({"invoice_id": inv.id, "public_id": inv.public_id, "client_id": inv.client_id,
                     "total": inv.total, "amount_paid": inv.amount_paid,
                     "balance": max(0, inv.total - inv.amount_paid), "status": inv.status})
    by_service = {}
    for req in db.scalars(select(ServiceRequest)).all():
        total = db.scalar(select(func.coalesce(func.sum(Invoice.total), 0))
                          .where(Invoice.request_id == req.id)) or 0
        by_service[req.service_type] = by_service.get(req.service_type, 0) + total
    return {"period": period, "from": lo.isoformat(), "to": hi.isoformat(),
            "payments_received": received, "refunds": refunds, "net_received": received - refunds,
            "outstanding": sum(r["balance"] for r in rows), "invoices": rows,
            "revenue_by_service": by_service}
