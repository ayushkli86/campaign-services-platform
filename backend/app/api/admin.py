from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session, aliased

from app.audit import record
from app.catalog import LEGACY_STATUS_ALIASES, REQUEST_STATUSES, canonical_status, queue_key_for
from app.db import get_db
from app.models import (Attachment, AuditLog, ContactMessage, FollowUp, Invoice,
                        Notification, Payment, ProjectMessage, Revision, ServiceRequest,
                        SMSCampaign, User, UserProfile)
from app.request_engine import queue_keys
from app.schemas import AccountIn, FollowUpIn, FollowUpUpdateIn, InternalNoteIn, StaffUpdateIn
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
def clients(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
            db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    query = select(User, UserProfile).outerjoin(
        UserProfile, UserProfile.user_id == User.id
    ).where(User.role == "client")
    if user.role == "staff":
        assigned_clients = select(ServiceRequest.client_id).where(
            ServiceRequest.assigned_to == user.id
        ).distinct()
        query = query.where(User.id.in_(assigned_clients))
    rows = db.execute(
        query.order_by(User.created_at.desc(), User.id.desc())
        .offset(skip).limit(limit)
    ).all()
    return [_user_out(account, profile) for account, profile in rows]


@router.post("/admin/clients", status_code=201)
def create_client(data: AccountIn, db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    return _create_account(data, "client", db, user)


@router.get("/admin/clients/{client_id}/overview")
def client_overview(
    client_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    """Return a management-only snapshot using the client's existing records."""
    client = db.get(User, client_id)
    if not client or client.role != "client":
        raise HTTPException(404, "Client not found")

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == client.id))
    requests = db.scalars(
        select(ServiceRequest)
        .where(ServiceRequest.client_id == client.id)
        .order_by(ServiceRequest.updated_at.desc())
        .limit(10)
    ).all()

    statuses: dict[str, int] = {}
    status_rows = db.execute(
        select(ServiceRequest.status, func.count())
        .where(ServiceRequest.client_id == client.id)
        .group_by(ServiceRequest.status)
    ).all()
    for status, count in status_rows:
        key = canonical_status(status)
        statuses[key] = statuses.get(key, 0) + count

    finance_rows = db.execute(
        select(
            Invoice.currency,
            func.count(),
            func.coalesce(func.sum(Invoice.total), 0),
            func.coalesce(func.sum(Invoice.amount_paid), 0),
        )
        .where(Invoice.client_id == client.id)
        .group_by(Invoice.currency)
    ).all()
    financials = [
        {
            "currency": currency,
            "invoice_count": count,
            "invoiced_total": total,
            "paid_total": amount_paid,
            "outstanding_total": max(0, total - amount_paid),
        }
        for currency, count, total, amount_paid in finance_rows
    ]
    invoice_count = sum(item["invoice_count"] for item in financials)

    messages = db.execute(
        select(ProjectMessage, User.name)
        .join(ServiceRequest, ProjectMessage.request_id == ServiceRequest.id)
        .outerjoin(User, User.id == ProjectMessage.sender_id)
        .where(ServiceRequest.client_id == client.id)
        .order_by(ProjectMessage.created_at.desc(), ProjectMessage.id.desc())
        .limit(8)
    ).all()
    recent_messages = [{
        "id": message.id,
        "request_id": message.request_id,
        "sender": sender_name or "Former user",
        "body": message.body,
        "is_internal": message.is_internal,
        "created_at": message.created_at,
    } for message, sender_name in messages]

    # One compact relationship timeline assembled from existing records.
    # Each source is bounded and joined in SQL; no per-row relationship queries.
    activity = []

    def add_activity(event_id, kind, title, detail, created_at, actor=None,
                     request_id=None, request_public_id=None, internal=False):
        if created_at is None:
            return
        activity.append({
            "id": f"{kind}-{event_id}", "kind": kind, "title": title,
            "detail": detail or "", "created_at": created_at, "actor": actor,
            "request_id": request_id, "request_public_id": request_public_id,
            "is_internal": internal,
        })

    for item in db.scalars(select(ServiceRequest).where(
        ServiceRequest.client_id == client.id
    ).order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc()).limit(20)).all():
        add_activity(item.id, "request", "Request created", item.title,
                     item.created_at, request_id=item.id, request_public_id=item.public_id)

    status_events = db.execute(
        select(AuditLog, User.name, ServiceRequest.public_id)
        .join(ServiceRequest, ServiceRequest.id == AuditLog.entity_id)
        .outerjoin(User, User.id == AuditLog.actor_id)
        .where(AuditLog.entity_type == "service_request", AuditLog.action == "status_changed",
               ServiceRequest.client_id == client.id)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(30)
    ).all()
    for event, actor_name, public_id in status_events:
        add_activity(event.id, "status", "Request status changed",
                     f"{event.previous_value or '—'} → {event.new_value or '—'}",
                     event.created_at, actor_name, event.entity_id, public_id)

    message_events = db.execute(
        select(ProjectMessage, User.name, ServiceRequest.public_id)
        .join(ServiceRequest, ServiceRequest.id == ProjectMessage.request_id)
        .outerjoin(User, User.id == ProjectMessage.sender_id)
        .where(ServiceRequest.client_id == client.id)
        .order_by(ProjectMessage.created_at.desc(), ProjectMessage.id.desc()).limit(30)
    ).all()
    for message, actor_name, public_id in message_events:
        add_activity(message.id, "message", "Internal note" if message.is_internal else "Project message",
                     message.body, message.created_at, actor_name, message.request_id,
                     public_id, message.is_internal)

    file_events = db.execute(
        select(Attachment, User.name, ServiceRequest.public_id)
        .join(ServiceRequest, ServiceRequest.id == Attachment.request_id)
        .outerjoin(User, User.id == Attachment.uploader_id)
        .where(ServiceRequest.client_id == client.id)
        .order_by(Attachment.created_at.desc(), Attachment.id.desc()).limit(30)
    ).all()
    for attachment, actor_name, public_id in file_events:
        add_activity(attachment.id, "file", f"{attachment.kind.title()} uploaded",
                     attachment.original_name, attachment.created_at, actor_name,
                     attachment.request_id, public_id, attachment.kind == "draft")
        if attachment.is_final and attachment.approved_at:
            add_activity(attachment.id, "approval", "Deliverable approved",
                         attachment.original_name, attachment.approved_at,
                         None, attachment.request_id, public_id)

    invoice_events = db.scalars(select(Invoice).where(
        Invoice.client_id == client.id
    ).order_by(Invoice.created_at.desc(), Invoice.id.desc()).limit(20)).all()
    for invoice in invoice_events:
        add_activity(invoice.id, "invoice", "Invoice issued",
                     f"{invoice.public_id} · {invoice.currency} {invoice.total:,}",
                     invoice.created_at, request_public_id=None)

    payment_events = db.execute(
        select(Payment, Invoice.public_id, User.name)
        .join(Invoice, Invoice.id == Payment.invoice_id)
        .outerjoin(User, User.id == Payment.recorded_by)
        .where(Payment.client_id == client.id)
        .order_by(Payment.created_at.desc(), Payment.id.desc()).limit(20)
    ).all()
    for payment, invoice_public_id, actor_name in payment_events:
        add_activity(payment.id, "payment", "Payment recorded",
                     f"{payment.public_id} · {payment.amount:,} · {payment.method} · {invoice_public_id}",
                     payment.created_at, actor_name)

    follow_up_creator = aliased(User)
    follow_up_assignee = aliased(User)
    follow_up_events = db.execute(
        select(FollowUp, follow_up_creator.name, follow_up_assignee.name, ServiceRequest.public_id)
        .outerjoin(follow_up_creator, follow_up_creator.id == FollowUp.created_by)
        .outerjoin(follow_up_assignee, follow_up_assignee.id == FollowUp.assigned_to)
        .outerjoin(ServiceRequest, ServiceRequest.id == FollowUp.request_id)
        .where(FollowUp.client_id == client.id)
        .order_by(FollowUp.created_at.desc(), FollowUp.id.desc()).limit(20)
    ).all()
    for follow_up, creator_name, assignee_name, public_id in follow_up_events:
        add_activity(follow_up.id, "follow-up", "Follow-up created",
                     follow_up.title + (f" · Assigned to {assignee_name}" if assignee_name else ""),
                     follow_up.created_at, creator_name, follow_up.request_id, public_id, True)
        if follow_up.completed_at:
            add_activity(follow_up.id, "follow-up-completed", "Follow-up completed",
                         follow_up.outcome or follow_up.title, follow_up.completed_at,
                         assignee_name or creator_name, follow_up.request_id, public_id, True)

    revision_events = db.execute(
        select(Revision, User.name, ServiceRequest.public_id)
        .join(ServiceRequest, ServiceRequest.id == Revision.request_id)
        .outerjoin(User, User.id == Revision.requested_by)
        .where(ServiceRequest.client_id == client.id)
        .order_by(Revision.created_at.desc(), Revision.id.desc()).limit(20)
    ).all()
    for revision, actor_name, public_id in revision_events:
        add_activity(revision.id, "revision", "Revision requested",
                     revision.body, revision.created_at, actor_name,
                     revision.request_id, public_id)

    enquiries = db.scalars(select(ContactMessage).where(
        ContactMessage.converted_to_client_id == client.id
    ).order_by(ContactMessage.created_at.desc(), ContactMessage.id.desc()).limit(10)).all()
    for enquiry in enquiries:
        add_activity(enquiry.id, "enquiry", "Enquiry converted",
                     enquiry.subject or enquiry.message[:180],
                     enquiry.handled_at or enquiry.created_at, None)

    activity.sort(key=lambda item: item["created_at"].timestamp(), reverse=True)
    activity = activity[:40]

    active_statuses = {
        "submitted", "queued", "under_review", "information_required", "working",
        "internal_review", "client_review", "revision_requested", "on_hold",
    }
    client_data = _user_out(client, profile)
    client_data["address"] = profile.address if profile else ""

    return {
        "client": client_data,
        "summary": {
            "total_requests": sum(statuses.values()),
            "active_requests": sum(
                count for status, count in statuses.items() if status in active_statuses
            ),
            "completed_requests": statuses.get("finished", 0),
            "requests_by_status": statuses,
            "invoice_count": invoice_count,
            "financials": financials,
        },
        "recent_requests": [_project_out(item) for item in requests],
        "recent_messages": recent_messages,
        "recent_activity": activity,
    }


def _follow_up_out(item, client, assignee):
    return {
        "id": item.id,
        "client_id": item.client_id,
        "client_name": client.name if client else "Former client",
        "request_id": item.request_id,
        "title": item.title,
        "notes": item.notes,
        "assigned_to": item.assigned_to,
        "assignee_name": assignee.name if assignee else None,
        "due_at": item.due_at,
        "priority": item.priority,
        "status": item.status,
        "outcome": item.outcome,
        "completed_at": item.completed_at,
        "created_by": item.created_by,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


@router.get("/admin/follow-ups")
def follow_ups(
    status: str | None = None,
    overdue_only: bool = False,
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE, "staff")),
):
    conditions = []
    if user.role == "staff":
        conditions.append(FollowUp.assigned_to == user.id)
    if status:
        conditions.append(FollowUp.status == status)
    if overdue_only:
        conditions.extend([
            FollowUp.status == "open",
            FollowUp.due_at.is_not(None),
            FollowUp.due_at < datetime.now(timezone.utc),
        ])
    client_user = aliased(User)
    assignee_user = aliased(User)
    rows = db.execute(
        select(FollowUp, client_user, assignee_user)
        .join(client_user, FollowUp.client_id == client_user.id)
        .outerjoin(assignee_user, FollowUp.assigned_to == assignee_user.id)
        .where(*conditions)
        .order_by(FollowUp.due_at.asc().nullslast(), FollowUp.created_at.desc())
        .limit(limit)
    ).all()
    return [_follow_up_out(item, client, assignee) for item, client, assignee in rows]


@router.post("/admin/follow-ups", status_code=201)
def create_follow_up(
    data: FollowUpIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    client = db.get(User, data.client_id)
    if not client or client.role != "client":
        raise HTTPException(404, "Client not found")
    if data.request_id:
        request = db.get(ServiceRequest, data.request_id)
        if not request or request.client_id != client.id:
            raise HTTPException(422, "The selected request does not belong to this client")
    if data.assigned_to:
        assignee = db.get(User, data.assigned_to)
        if not assignee or assignee.role not in {"staff", "manager", "admin", "super_admin"} or not assignee.is_active:
            raise HTTPException(422, "Select an active team member")
    if data.due_at and data.due_at.tzinfo is None:
        raise HTTPException(422, "Due date must include a timezone")
    item = FollowUp(**data.model_dump(), created_by=user.id)
    db.add(item)
    db.flush()
    if item.assigned_to:
        notify(
            db, item.assigned_to, "Client follow-up assigned",
            f"{item.title} · {client.name}",
            kind="follow_up", request_id=item.request_id,
        )
    record(db, user, "follow_up_created", "follow_up", item.id, "", item.status)
    db.commit()
    db.refresh(item)
    return _follow_up_out(
        item,
        db.get(User, item.client_id),
        db.get(User, item.assigned_to) if item.assigned_to else None,
    )


@router.patch("/admin/follow-ups/{follow_up_id}")
def update_follow_up(
    follow_up_id: int,
    data: FollowUpUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE, "staff")),
):
    item = db.get(FollowUp, follow_up_id)
    if not item:
        raise HTTPException(404, "Follow-up not found")
    if user.role == "staff":
        if item.assigned_to != user.id:
            raise HTTPException(404, "Follow-up not found")
        changes = data.model_dump(exclude_unset=True)
        if set(changes) - {"status", "outcome"}:
            raise HTTPException(403, "Staff can only complete their assigned follow-ups")
        if changes.get("status") not in (None, "completed"):
            raise HTTPException(403, "Staff can only complete assigned follow-ups")
    else:
        changes = data.model_dump(exclude_unset=True)

    if "assigned_to" in changes and changes["assigned_to"] is not None:
        assignee = db.get(User, changes["assigned_to"])
        if not assignee or assignee.role not in {"staff", "manager", "admin", "super_admin"} or not assignee.is_active:
            raise HTTPException(422, "Select an active team member")
    if "due_at" in changes and changes["due_at"] is not None and changes["due_at"].tzinfo is None:
        raise HTTPException(422, "Due date must include a timezone")

    previous_status = item.status
    previous_assignee = item.assigned_to
    for field, value in changes.items():
        setattr(item, field, value)
    if item.assigned_to and item.assigned_to != previous_assignee:
        notify(
            db, item.assigned_to, "Client follow-up assigned",
            item.title, kind="follow_up", request_id=item.request_id,
        )
    if item.status == "completed":
        item.completed_at = datetime.now(timezone.utc)
    elif item.status == "open":
        item.completed_at = None
        item.outcome = ""
    if changes:
        record(
            db, user, "follow_up_updated", "follow_up", item.id,
            previous_status, item.status,
        )
    db.commit()
    db.refresh(item)
    return _follow_up_out(
        item,
        db.get(User, item.client_id),
        db.get(User, item.assigned_to) if item.assigned_to else None,
    )


@router.get("/admin/staff")
def staff(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    rows = db.execute(
        select(User, UserProfile)
        .outerjoin(UserProfile, UserProfile.user_id == User.id)
        .where(User.role.in_(["staff", "manager", "admin", "super_admin"]))
        .order_by(User.created_at.desc(), User.id.desc()).limit(200)
    ).all()
    return [_user_out(account, profile) for account, profile in rows]


@router.post("/admin/staff", status_code=201)
def create_staff(data: AccountIn, db: Session = Depends(get_db), user: User = Depends(require_roles(*ADMIN))):
    return _create_account(data, data.role, db, user)


@router.patch("/admin/staff/{user_id}")
def update_staff(user_id: int, data: StaffUpdateIn, db: Session = Depends(get_db),
                 user: User = Depends(require_roles(*ADMIN))):
    target = db.get(User, user_id)
    if not target or target.role == "client":
        raise HTTPException(404, "Staff account not found")

    changes = data.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(422, "Provide at least one staff field to update")
    if target.id == user.id and (
        changes.get("is_active") is False
        or ("role" in changes and changes["role"] != target.role)
    ):
        raise HTTPException(409, "You cannot deactivate or change the role of your own account")
    if target.role == "super_admin" and user.role != "super_admin":
        raise HTTPException(403, "Only a super administrator can modify this account")
    if changes.get("role") == "super_admin" and user.role != "super_admin":
        raise HTTPException(403, "Only a super administrator can grant this role")

    if "is_active" in changes:
        target.is_active = changes["is_active"]
    if "role" in changes:
        target.role = changes["role"]
    if "service_types" in changes:
        get_or_create_profile(db, target).service_types = changes["service_types"]

    record(db, user, "staff_updated", "user", target.id, "", str(changes))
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
             skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
             db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    query = select(ServiceRequest).join(User, ServiceRequest.client_id == User.id)
    if user.role == "staff":
        query = query.where(ServiceRequest.assigned_to == user.id)
    if service_type:
        query = query.where(ServiceRequest.service_type == service_type)
    if status:
        candidates = [status] + [legacy for legacy, canonical in LEGACY_STATUS_ALIASES.items()
                                  if canonical == status]
        query = query.where(ServiceRequest.status.in_(candidates))
    if q and q.strip():
        needle = q.strip().lower()
        query = query.where(or_(
            func.lower(ServiceRequest.public_id).contains(needle, autoescape=True),
            func.lower(ServiceRequest.title).contains(needle, autoescape=True),
            func.lower(ServiceRequest.description).contains(needle, autoescape=True),
            func.lower(ServiceRequest.service_type).contains(needle, autoescape=True),
            func.lower(User.name).contains(needle, autoescape=True),
        ))
    rows = db.scalars(query.order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc())
                      .offset(skip).limit(limit)).all()
    keys = queue_keys(db)
    return [_project_out(r, keys) for r in rows]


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
        candidates = [status] + [legacy for legacy, canonical in LEGACY_STATUS_ALIASES.items()
                                  if canonical == status]
        query = query.where(ServiceRequest.status.in_(candidates))
    rows = db.scalars(query.order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc()).limit(500)).all()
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
    rows = db.execute(select(AuditLog, User.name).outerjoin(
        User, User.id == AuditLog.actor_id
    ).where(
        AuditLog.entity_type == "service_request",
        AuditLog.entity_id == request_id,
        AuditLog.action == "status_changed",
    ).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(100)).all()
    history = []
    for row, actor_name in rows:
        previous = canonical_status(row.previous_value or "")
        current = canonical_status(row.new_value or "")
        if not previous and not current:
            continue
        history.append({
            "id": row.id,
            "previous_status": previous or None,
            "status": current or None,
            "previous_label": labels.get(previous, previous) or None,
            "label": labels.get(current, current) or None,
            "changed_at": row.created_at,
            "changed_by": actor_name,
        })
    return history


@router.post("/admin/requests/{request_id}/notes")
def add_internal_note(request_id: int, data: InternalNoteIn, db: Session = Depends(get_db),
                      user: User = Depends(require_roles(*MANAGE, "staff"))):
    r = db.get(ServiceRequest, request_id)
    if not r:
        raise HTTPException(404, "Request not found")
    if user.role == "staff" and r.assigned_to != user.id:
        raise HTTPException(403, "Not assigned to this request")
    r.internal_notes = (r.internal_notes + "\n" + data.body).strip()
    record(db, user, "internal_note_added", "service_request", r.id)
    db.commit()
    return {"internal_notes": r.internal_notes}


@router.get("/admin/overview")
def overview(period: str = "30d", start: str | None = None, end: str | None = None,
             db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE, "staff"))):
    lo, hi = window_bounds(period, start, end)
    is_staff = user.role == "staff"
    can_see_finance = user.role in {"admin", "super_admin"}
    scope = [ServiceRequest.assigned_to == user.id] if is_staff else []
    counts = {item["key"]: 0 for item in REQUEST_STATUSES}
    status_rows = db.execute(
        select(ServiceRequest.status, func.count())
        .where(*scope).group_by(ServiceRequest.status)
    ).all()
    for current, count in status_rows:
        key = canonical_status(current)
        if key in counts:
            counts[key] += count
    service_rows = db.execute(
        select(ServiceRequest.service_type, func.count())
        .where(*scope).group_by(ServiceRequest.service_type)
    ).all()
    by_service = {service: count for service, count in service_rows}
    new_requests = db.scalar(
        select(func.count()).select_from(ServiceRequest)
        .where(ServiceRequest.created_at >= lo, ServiceRequest.created_at < hi, *scope)
    ) or 0
    if is_staff:
        clients_total = db.scalar(
            select(func.count(func.distinct(ServiceRequest.client_id))).where(*scope)
        ) or 0
        clients_active = db.scalar(
            select(func.count(func.distinct(ServiceRequest.client_id)))
            .join(User, User.id == ServiceRequest.client_id)
            .where(*scope, User.is_active.is_(True))
        ) or 0
    else:
        clients_total = db.scalar(select(func.count()).select_from(User).where(User.role == "client")) or 0
        clients_active = db.scalar(select(func.count()).select_from(User)
                                   .where(User.role == "client", User.is_active.is_(True))) or 0
    if can_see_finance:
        paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0))
                         .where(Payment.created_at >= lo, Payment.created_at < hi)) or 0
        unpaid = db.scalar(select(func.coalesce(func.sum(Invoice.total - Invoice.amount_paid), 0))) or 0
    else:
        paid = unpaid = 0
    sms_statuses = ["awaiting_review", "approved", "submitted", "unknown", "paused"]
    sms = ({status: (db.scalar(select(func.count()).select_from(SMSCampaign)
                               .where(SMSCampaign.status == status)) or 0)
            for status in sms_statuses} if not is_staff else {status: 0 for status in sms_statuses})
    recent_query = select(ServiceRequest).where(*scope).order_by(
        ServiceRequest.created_at.desc(), ServiceRequest.id.desc()
    ).limit(10)
    recent = db.scalars(recent_query).all()
    audits = [] if is_staff else db.scalars(
        select(User).where(
            User.is_active.is_(True),
            User.role.in_(["staff", "manager", "admin", "super_admin"]),
        ).order_by(User.created_at.desc()).limit(5)
    ).all()
    return {"period": period, "from": lo.isoformat(), "to": hi.isoformat(),
            "clients_total": clients_total, "clients_active": clients_active,
            "new_requests_in_period": new_requests,
            "requests_by_status": counts, "requests_by_service": by_service,
            "sms_by_status": sms, "payments_received_in_period": paid,
            "outstanding_invoices": unpaid,
            "recent_requests": [_project_out(r) for r in recent],
            "active_staff": [{"id": u.id, "name": u.name, "role": u.role} for u in audits]}


@router.get("/admin/reports/operations")
def operations_report(period: str = "30d", start: str | None = None, end: str | None = None,
                      db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    lo, hi = window_bounds(period, start, end)
    window = (ServiceRequest.created_at >= lo, ServiceRequest.created_at < hi)
    total = db.scalar(select(func.count()).select_from(ServiceRequest).where(*window)) or 0
    service_rows = db.execute(
        select(ServiceRequest.service_type, func.count())
        .where(*window).group_by(ServiceRequest.service_type)
    ).all()
    status_rows = db.execute(
        select(ServiceRequest.status, func.count())
        .where(*window).group_by(ServiceRequest.status)
    ).all()
    by_service = {service: count for service, count in service_rows}
    by_status = {}
    for raw_status, count in status_rows:
        key = canonical_status(raw_status)
        by_status[key] = by_status.get(key, 0) + count
    return {"period": period, "from": lo.isoformat(), "to": hi.isoformat(),
            "total_requests": total, "completed": by_status.get("finished", 0),
            "by_service": by_service, "by_status": by_status}
