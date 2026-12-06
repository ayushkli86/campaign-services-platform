from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from app.audit import record
from app.catalog import canonical_status
from app.workflow_states import TERMINAL_STAGES
from app.db import get_db
from app.events import publish
from app.models import Notification, ProjectMessage, ServiceRequest, User
from app.schemas import NotificationBroadcastIn, ProjectMessageIn, RevisionIn
from app.security import current_user, require_roles
from app.utils import notify

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager", "staff")


def _message_out(m):
    sender = m.sender
    return {"id": m.id, "request_id": m.request_id, "body": m.body,
            "is_internal": m.is_internal,
            "sender": {"id": sender.id, "name": sender.name, "role": sender.role} if sender else None,
            "created_at": m.created_at}


def _assert_client_request(db, request_id, user_id):
    req = db.get(ServiceRequest, request_id)
    if not req or req.client_id != user_id:
        raise HTTPException(404, "Request not found")
    return req


def _assert_staff_request(db, request_id, user):
    req = db.get(ServiceRequest, request_id)
    if not req:
        raise HTTPException(404, "Request not found")
    if user.role == "staff" and req.assigned_to != user.id:
        raise HTTPException(403, "Not assigned to this request")
    return req


@router.get("/client/messages")
def client_messages(request_id: int | None = None, db: Session = Depends(get_db),
                    user: User = Depends(current_user)):
    query = select(ProjectMessage).join(ServiceRequest, ProjectMessage.request_id == ServiceRequest.id)
    query = query.where(ServiceRequest.client_id == user.id, ProjectMessage.is_internal.is_(False))
    if request_id is not None:
        query = query.where(ProjectMessage.request_id == request_id)
    rows = db.scalars(
        query.options(selectinload(ProjectMessage.sender))
        .order_by(ProjectMessage.created_at.desc(), ProjectMessage.id.desc()).limit(500)
    ).all()
    rows.reverse()
    return [_message_out(m) for m in rows]


@router.post("/client/messages", status_code=201)
def client_send_message(data: ProjectMessageIn, db: Session = Depends(get_db),
                        user: User = Depends(current_user)):
    _assert_client_request(db, data.request_id, user.id)
    req = db.get(ServiceRequest, data.request_id)
    m = ProjectMessage(request_id=req.id, sender_id=user.id, body=data.body, is_internal=False)
    db.add(m)
    db.flush()
    # Admin/staff inbox notices are created by publish(); message content is
    # deliberately excluded from persistent notifications and push payloads.
    publish(db, req, "message.created", user, audiences=("admin",))
    db.commit()
    db.refresh(m)
    return _message_out(m)


@router.get("/admin/messages")
def admin_messages(request_id: int | None = None, skip: int = Query(0, ge=0),
                   limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db),
                   user: User = Depends(require_roles(*MANAGE))):
    query = select(ProjectMessage)
    if request_id is not None:
        query = query.where(ProjectMessage.request_id == request_id)
    if user.role == "staff":
        allowed = select(ServiceRequest.id).where(ServiceRequest.assigned_to == user.id)
        query = query.where(ProjectMessage.request_id.in_(allowed))
    rows = db.scalars(
        query.options(selectinload(ProjectMessage.sender))
        .order_by(ProjectMessage.created_at.desc(), ProjectMessage.id.desc())
        .offset(skip).limit(limit)
    ).all()
    return [_message_out(m) for m in rows]


@router.post("/admin/messages", status_code=201)
def admin_send_message(data: ProjectMessageIn, db: Session = Depends(get_db),
                       user: User = Depends(require_roles(*MANAGE))):
    req = _assert_staff_request(db, data.request_id, user)
    m = ProjectMessage(request_id=req.id, sender_id=user.id, body=data.body,
                       is_internal=bool(data.is_internal))
    db.add(m)
    db.flush()
    if not m.is_internal:
        notify(db, req.client_id, "New message from your project team", data.body[:200],
               kind="message", request_id=req.id)
    # Both sides refresh their message list from the event; internal notes stay
    # staff-only and never reach the client audience.
    publish(db, req, "message.created", user,
            audiences=("admin",) if m.is_internal else ("client", "admin"))
    record(db, user, "message_sent" if not m.is_internal else "internal_note_added",
           "project_message", m.id)
    db.commit()
    db.refresh(m)
    return _message_out(m)


@router.get("/client/notifications")
def client_notifications(unread_only: bool = False, db: Session = Depends(get_db),
                         user: User = Depends(current_user)):
    query = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        query = query.where(Notification.is_read.is_(False))
    rows = db.scalars(query.order_by(Notification.created_at.desc()).limit(200)).all()
    return [{"id": n.id, "title": n.title, "body": n.body, "kind": n.kind,
             "request_id": n.request_id, "is_read": n.is_read, "created_at": n.created_at}
            for n in rows]


@router.post("/admin/notifications/broadcast", status_code=201)
def broadcast_client_notification(
    data: NotificationBroadcastIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "super_admin", "manager")),
):
    """Persist an in-app announcement for every active client account."""
    recipients = db.scalars(
        select(User.id).where(User.role == "client", User.is_active.is_(True))
    ).all()
    if not recipients:
        raise HTTPException(409, "There are no active client accounts to notify")

    for recipient_id in recipients:
        notify(db, recipient_id, data.title, data.body, kind=data.priority)
    record(
        db, user, "client_notification_broadcast", "notification_broadcast", user.id,
        new=f"{len(recipients)} recipients; priority={data.priority}; title={data.title}",
    )
    db.commit()
    return {"sent": len(recipients), "priority": data.priority}


@router.post("/client/notifications/{notification_id}/read")
def mark_read(notification_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notification not found")
    n.is_read = True
    db.commit()
    return {"is_read": True}


@router.post("/client/notifications/read-all")
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(current_user)):
    db.execute(
        update(Notification).where(
            Notification.user_id == user.id, Notification.is_read.is_(False)
        ).values(is_read=True)
    )
    db.commit()
    return {"updated": True}


@router.get("/admin/notifications")
def admin_notifications(
    unread_only: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    query = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        query = query.where(Notification.is_read.is_(False))
    rows = db.scalars(query.order_by(Notification.created_at.desc(), Notification.id.desc()).limit(200)).all()
    return [{"id": n.id, "title": n.title, "body": n.body, "kind": n.kind,
             "request_id": n.request_id, "is_read": n.is_read, "created_at": n.created_at}
            for n in rows]


@router.post("/admin/notifications/{notification_id}/read")
def admin_mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    notification = db.get(Notification, notification_id)
    if not notification or notification.user_id != user.id:
        raise HTTPException(404, "Notification not found")
    notification.is_read = True
    db.commit()
    return {"is_read": True}


@router.post("/admin/notifications/read-all")
def admin_mark_all_notifications_read(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    db.execute(update(Notification).where(
        Notification.user_id == user.id,
        Notification.is_read.is_(False),
    ).values(is_read=True))
    db.commit()
    return {"updated": True}


@router.post("/client/requests/{request_id}/revision", status_code=201)
def request_revision(request_id: int, data: RevisionIn, db: Session = Depends(get_db),
                     user: User = Depends(current_user)):
    from app.models import Revision
    req = _assert_client_request(db, request_id, user.id)
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot receive revisions")
    r = Revision(request_id=req.id, requested_by=user.id, body=data.body)
    db.add(r)
    req.status = "revision_requested"
    record(db, user, "revision_requested", "service_request", req.id)
    publish(db, req, "request.revision_requested", user, audiences=("admin",), status=req.status)
    db.commit()
    return {"id": r.id, "request_status": "revision_requested"}


@router.get("/client/requests/{request_id}/revisions")
def list_revisions(request_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    from app.models import Revision
    _assert_client_request(db, request_id, user.id)
    rows = db.scalars(select(Revision).where(Revision.request_id == request_id)
                      .order_by(Revision.created_at.desc(), Revision.id.desc()).limit(300)).all()
    return [{"id": r.id, "body": r.body, "resolved": r.resolved, "created_at": r.created_at} for r in rows]


@router.post("/admin/revisions/{revision_id}/resolve")
def resolve_revision(revision_id: int, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    from app.models import Revision
    r = db.get(Revision, revision_id)
    if not r:
        raise HTTPException(404, "Revision not found")
    req = _assert_staff_request(db, r.request_id, user)
    if r.resolved:
        raise HTTPException(409, "This revision has already been resolved")
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot be reopened by a revision")
    r.resolved = True
    req.status = "working"
    record(db, user, "revision_resolved", "service_request", req.id)
    notify(db, req.client_id, "Revision noted", "Your revision request has been acknowledged.",
           kind="revision", request_id=req.id)
    publish(db, req, "request.status_updated", user,
            audiences=("client", "admin"), status=req.status)
    db.commit()
    return {"resolved": True}


@router.get("/admin/revisions")
def list_all_revisions(
    unresolved_only: bool = Query(default=False),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=300),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    """Paginated revision queue, scoped to assigned requests for staff."""
    from app.models import Revision

    query = (
        select(Revision, ServiceRequest, User)
        .join(ServiceRequest, Revision.request_id == ServiceRequest.id)
        .outerjoin(User, User.id == Revision.requested_by)
        .order_by(Revision.created_at.desc(), Revision.id.desc())
    )
    if unresolved_only:
        query = query.where(Revision.resolved.is_(False))
    if user.role == "staff":
        query = query.where(ServiceRequest.assigned_to == user.id)

    rows = db.execute(query.offset(skip).limit(limit)).all()
    return [
        {
            "id": revision.id,
            "request_id": revision.request_id,
            "public_id": request.public_id,
            "title": request.title,
            "request_status": canonical_status(request.status),
            "body": revision.body,
            "resolved": revision.resolved,
            "requested_by": requester.name if requester else None,
            "created_at": revision.created_at,
        }
        for revision, request, requester in rows
    ]
