from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.audit import record
from app.catalog import REQUEST_STATUSES, canonical_status, queue_key_for
from app.db import get_db
from app.models import (Attachment, AuditLog, Invoice, Notification, Payment,
                        ServiceRequest, SMSCampaign, User, UserProfile)
from app.request_engine import queue_keys
from app.schemas import AccountIn
from app.security import current_user, hash_password, require_roles
from app.utils import get_or_create_profile, notify, window_bounds

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager")
ADMIN = ("admin", "super_admin")


def _user_out(u, profile=None):
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role,
            "is_active": u.is_active, "created_at": u.created_at,
            "phone": profile.phone if profile else "",
            "organization": profile.organization if profile else "",
            "service_types": profile.service_types if profile else ""}


def _create_account(data: AccountIn, role: str, db, actor):
    if db.scalar(select(User).where(User.email == data.email.lower())):
        raise HTTPException(409, "Email already registered")
    user = User(name=data.name, email=data.email.lower(),
                password_hash=hash_password(data.password), role=role, is_active=True)
    db.add(user)
    db.flush()
    p = get_or_create_profile(db, user)
    p.phone, p.organization, p.service_types = data.phone, data.organization, data.service_types
    record(db, actor, "account_created", "user", user.id, "", role)
    db.commit()
    db.refresh(user)
    return _user_out(user, p)


@router.get("/admin/clients")
def clients(skip: int = 0, limit: int = Query(50, le=200), db: Session = Depends(get_db),
            user: User = Depends(require_roles(*MANAGE, "staff"))):
    rows = db.scalars(select(User).where(User.role == "client").order_by(User.created_at.desc())
                      .offset(skip).limit(limit)).all()
    return [_user_out(u, db.query(UserProfile).filter_by(user_id=u.id).first()) for u in rows]


@router.post("/admin/clients", status_code=201)
def create_client(data: AccountIn, db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    return _create_account(data, "client", db, user)


@router.get("/admin/staff")
def staff(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    rows = db.scalars(select(User).where(User.role.in_(["staff", "manager", "admin", "super_admin"]))
                      .order_by(User.created_at.desc())).all()
    return [_user_out(u, db.query(UserProfile).filter_by(user_id=u.id).first()) for u in rows]


@router.post("/admin/staff", status_code=201)
def create_staff(data: AccountIn, db: Session = Depends(get_db), user: User = Depends(require_roles(*ADMIN))):
    return _create_account(data, data.role, db, user)


@router.patch("/admin/staff/{user_id}")
def update_staff(user_id: int, data: dict, db: Session = Depends(get_db),
                 user: User = Depends(require_roles(*ADMIN))):
    target = db.get(User, user_id)
    if not target or target.role == "client":
        raise HTTPException(404, "Staff account not found")
    if "is_active" in data:
        target.is_active = bool(data["is_active"])
    if "role" in data:
        if data["role"] not in {"staff", "manager", "admin", "super_admin"}:
            raise HTTPException(400, "Invalid staff role")
        target.role = data["role"]
    if "service_types" in data:
        get_or_create_profile(db, target).service_types = str(data["service_types"])[:500]
    record(db, user, "staff_updated", "user", target.id, "", str(data))
    db.commit()
    return _user_out(target, db.query(UserProfile).filter_by(user_id=target.id).first())


def _project_out(r, keys=None):
    return {"id": r.id, "public_id": r.public_id, "client_id": r.client_id,
            "service_type": r.service_type,
            "queue_key": (keys or {}).get(r.service_type, queue_key_for(r.service_type)),
            "title": r.title, "description": r.description,
            "status": canonical_status(r.status), "priority": r.priority, "assigned_to": r.assigned_to,
            "deadline": r.requested_deadline, "quote_amount": r.quote_amount,
            "currency": r.quote_currency, "created_at": r.created_at, "updated_at": r.updated_at}


@router.get("/admin/projects")
def projects(service_type: str | None = None, status: str | None = None, q: str | None = None,
             skip: int = 0, limit: int = Query(50, le=200), db: Session = Depends(get_db),
             user: User = Depends(require_roles(*MANAGE, "staff"))):
    query = select(ServiceRequest)
    if user.role == "staff":
        query = query.where(ServiceRequest.assigned_to == user.id)
    if service_type:
        query = query.where(ServiceRequest.service_type == service_type)
    if status:
        query = query.where(ServiceRequest.status == status)
    rows = db.scalars(query.order_by(ServiceRequest.created_at.desc()).offset(skip).limit(limit)).all()
    keys = queue_keys(db)
    output = [_project_out(r, keys) for r in rows]
    if q:
        needle = q.strip().lower()
        names = {person.id: person.name for person in db.scalars(select(User)).all()}
        output = [row for row in output if any(needle in str(value or "").lower() for value in (
            row["public_id"], row["title"], row["description"], row["service_type"], names.get(row["client_id"])))]
    return output


@router.get("/admin/projects/{request_id}")
def project(request_id: int, db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    r = db.get(ServiceRequest, request_id)
    if not r:
        raise HTTPException(404, "Project not found")
    if user.role == "staff" and r.assigned_to != user.id:
        raise HTTPException(404, "Project not found")
    return {**_project_out(r, queue_keys(db)), "request_data": r.request_data,
            "internal_notes": r.internal_notes if user.role != "client" else ""}


@router.get("/client/projects")
def client_projects(status: str | None = None, db: Session = Depends(get_db),
                    user: User = Depends(current_user)):
    query = select(ServiceRequest).where(ServiceRequest.client_id == user.id)
    if status:
        query = query.where(ServiceRequest.status == status)
    rows = db.scalars(query.order_by(ServiceRequest.created_at.desc())).all()
    return [_project_out(r) for r in rows]


@router.get("/client/projects/{request_id}")
def client_project(request_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    r = db.get(ServiceRequest, request_id)
    if not r or r.client_id != user.id:
        raise HTTPException(404, "Project not found")
    return {**_project_out(r, queue_keys(db)), "request_data": r.request_data}


@router.get("/client/requests/{request_id}/status-history")
def client_status_history(request_id: int, db: Session = Depends(get_db),
                          user: User = Depends(current_user)):
    """Client-facing status timeline from the same audit trail admins use."""
    req = db.get(ServiceRequest, request_id)
    if not req or req.client_id != user.id:
        raise HTTPException(404, "Project not found")
    labels = {item["key"]: item["label"] for item in REQUEST_STATUSES}
    rows = db.scalars(select(AuditLog).where(
        AuditLog.entity_type == "service_request",
        AuditLog.entity_id == request_id,
        AuditLog.action == "status_changed",
    ).order_by(AuditLog.created_at.desc()).limit(100)).all()
    history = []
    for row in rows:
        previous = canonical_status(row.previous_value or "")
        current = canonical_status(row.new_value or "")
        if not previous and not current:
            continue
        actor = db.get(User, row.actor_id)
        history.append({
            "id": row.id,
            "previous_status": previous or None,
            "status": current or None,
            "previous_label": labels.get(previous, previous) or None,
            "label": labels.get(current, current) or None,
            "changed_at": row.created_at,
            "changed_by": actor.name if actor else None,
        })
    return history


@router.post("/admin/requests/{request_id}/notes")
def add_internal_note(request_id: int, body: str, db: Session = Depends(get_db),
                      user: User = Depends(require_roles(*MANAGE, "staff"))):
    r = db.get(ServiceRequest, request_id)
    if not r:
        raise HTTPException(404, "Request not found")
    if user.role == "staff" and r.assigned_to != user.id:
        raise HTTPException(403, "Not assigned to this request")
    r.internal_notes = (r.internal_notes + "\n" + body).strip()
    record(db, user, "internal_note_added", "service_request", r.id)
    db.commit()
    return {"internal_notes": r.internal_notes}


@router.get("/admin/overview")
def overview(period: str = "30d", start: str | None = None, end: str | None = None,
             db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    lo, hi = window_bounds(period, start, end)
    in_window = lambda col: db.scalar(select(func.count()).select_from(ServiceRequest)
                                      .where(col >= lo, col <= hi)) or 0
    counts = {item["key"]: 0 for item in REQUEST_STATUSES}
    for current in db.scalars(select(ServiceRequest.status)).all():
        key = canonical_status(current)
        if key in counts:
            counts[key] += 1
    by_service = {t: db.scalar(select(func.count()).select_from(ServiceRequest)
                               .where(ServiceRequest.service_type == t)) or 0
                  for t in ["bulk_sms", "video_editing", "social_media", "advertising",
                            "photo_editing", "graphic_design", "custom"]}
    clients_total = db.scalar(select(func.count()).select_from(User).where(User.role == "client")) or 0
    clients_active = db.scalar(select(func.count()).select_from(User)
                               .where(User.role == "client", User.is_active.is_(True))) or 0
    paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0))
                     .where(Payment.created_at >= lo, Payment.created_at <= hi)) or 0
    unpaid = db.scalar(select(func.coalesce(func.sum(Invoice.total - Invoice.amount_paid), 0))) or 0
    sms = {s: db.scalar(select(func.count()).select_from(SMSCampaign)
                        .where(SMSCampaign.status == s)) or 0
           for s in ["awaiting_review", "approved", "submitted", "unknown", "paused"]}
    recent = db.scalars(select(ServiceRequest).order_by(ServiceRequest.created_at.desc()).limit(10)).all()
    audits = db.scalars(select(User).where(User.is_active.is_(True)).limit(5)).all()
    return {"period": period, "from": lo.isoformat(), "to": hi.isoformat(),
            "clients_total": clients_total, "clients_active": clients_active,
            "new_requests_in_period": in_window(ServiceRequest.created_at),
            "requests_by_status": counts, "requests_by_service": by_service,
            "sms_by_status": sms, "payments_received_in_period": paid,
            "outstanding_invoices": unpaid,
            "recent_requests": [_project_out(r) for r in recent],
            "active_staff": [{"id": u.id, "name": u.name, "role": u.role} for u in audits]}


@router.get("/admin/reports/operations")
def operations_report(period: str = "30d", start: str | None = None, end: str | None = None,
                      db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    lo, hi = window_bounds(period, start, end)
    rows = db.scalars(select(ServiceRequest).where(ServiceRequest.created_at >= lo,
                                                   ServiceRequest.created_at <= hi)).all()
    return {"period": period, "from": lo.isoformat(), "to": hi.isoformat(),
            "total_requests": len(rows),
            "completed": sum(1 for r in rows if canonical_status(r.status) == "finished"),
            "by_service": {t: sum(1 for r in rows if r.service_type == t)
                           for t in {r.service_type for r in rows}},
            "by_status": {canonical_status(s): sum(1 for r in rows if canonical_status(r.status) == canonical_status(s))
                          for s in {r.status for r in rows}}}
