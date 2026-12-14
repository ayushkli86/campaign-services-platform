"""Polling-friendly realtime event feed for shared hosting.

PostgreSQL remains the source of truth: an event row is inserted in the same
transaction as the business change, so it can only be read after that change
has committed. The browser keeps a monotonic cursor and asks for newer rows.
This gives every authorized dashboard the same update without WebSockets,
Redis or an in-memory connection manager.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.catalog import canonical_status
from app.db import get_db
from app.models import RealtimeEvent, ServiceRequest, User
from app.security import current_user
from app.utils import notify_many

router = APIRouter(prefix="/api/v1")

EVENT_TYPES = frozenset(
    {
        "request.created",
        "request.assigned",
        "request.status_updated",
        "request.completed",
        "request.cancelled",
        "request.revision_requested",
        "request.plan_updated",
        "request.finance_updated",
        "campaign.status_updated",
        "file.ready",
        "message.created",
    }
)


def _admin_notice(event_type: str, payload: dict) -> tuple[str, str, str]:
    """Return a privacy-safe persistent inbox notice for an operational event."""
    ref = payload.get("public_id") or f"request #{payload.get('request_id', '')}"
    status = str(payload.get("status") or "").replace("_", " ")
    notices = {
        "request.created": ("New client request", f"{ref}: {payload.get('title') or 'A new request was submitted.'}", "request"),
        "request.assigned": ("Request assignment updated", f"{ref} was assigned to a team member.", "request"),
        "request.status_updated": ("Request status updated", f"{ref} is now {status or 'updated'}.", "status"),
        "request.completed": ("Request completed", f"{ref} has been marked complete.", "completed"),
        "request.cancelled": ("Request cancelled", f"{ref} has been cancelled.", "status"),
        "request.revision_requested": ("Client revision requested", f"A revision was requested for {ref}.", "revision"),
        "request.plan_updated": ("Project plan updated", f"The priority or deadline changed for {ref}.", "plan"),
        "request.finance_updated": ("Project finance updated", f"A quotation, invoice, payment or refund changed for {ref}.", "invoice"),
        "campaign.status_updated": ("SMS campaign updated", f"The SMS campaign for {ref} is now {status or 'updated'}.", "sms"),
        "file.ready": ("Project file updated", f"{payload.get('filename') or 'A file'} was added to {ref}.", "file"),
        "message.created": ("New project message", f"A new message was posted on {ref}. Open the project to read it.", "message"),
    }
    return notices.get(event_type, ("Project activity", f"There is a new update for {ref}.", "info"))


def event_type_for_status(status: str) -> str:
    """Map a stored status to the event type clients should receive."""
    target = canonical_status(status)
    if target == "finished":
        return "request.completed"
    if target == "cancelled":
        return "request.cancelled"
    if target == "revision_requested":
        return "request.revision_requested"
    return "request.status_updated"


def publish(
    db: Session,
    request: ServiceRequest,
    event_type: str,
    actor: User | None = None,
    *,
    audiences: tuple[str, ...] = ("admin",),
    status: str | None = None,
    raw_status: bool = False,
    extra: dict | None = None,
) -> int:
    """Stage event rows for the request. Caller must commit afterwards.

    The request version is bumped here so every published change carries a
    monotonically increasing version. Only an allowlisted payload is stored:
    never file paths, signed URLs, tokens, notes or recipient lists.

    ``status`` is canonicalized by default for request workflow changes. Set
    ``raw_status=True`` for campaign statuses, which use a separate vocabulary
    (e.g. ``approved``) and must not be translated into a request stage.
    ``extra`` may only carry a filename/file kind for file notifications.
    """
    if event_type not in EVENT_TYPES:
        raise ValueError(f"Unsupported realtime event type: {event_type}")
    if request.id is None:
        raise ValueError("Cannot publish an event for an unflushed request")

    request.version = (request.version or 0) + 1
    event_id = uuid.uuid4().hex
    current_status = (status or request.status) if raw_status else canonical_status(status or request.status)
    payload = {
        "request_id": request.id,
        "public_id": request.public_id,
        "title": request.title,
        "service_type": request.service_type,
        "status": current_status,
        "version": request.version,
    }
    if actor is not None:
        payload["actor"] = actor.name
    # Allowlisted, non-sensitive extras only. Never forward a message body,
    # note, signed URL or storage path into the event feed.
    if extra:
        for key in ("filename", "file_kind"):
            if key in extra:
                payload[key] = extra[key]

    for audience in audiences:
        if audience not in {"admin", "client"}:
            raise ValueError(f"Unsupported audience: {audience}")
        db.add(
            RealtimeEvent(
                event_id=event_id,
                type=event_type,
                request_id=request.id,
                request_version=request.version,
                audience=audience,
                client_id=request.client_id if audience == "client" else None,
                # Staff only see events for work assigned to them. Stored at
                # publish time so later reassignment cannot leak old events.
                assigned_to=request.assigned_to if audience == "admin" else None,
                actor_id=actor.id if actor is not None else None,
                payload=payload,
            )
        )
    # The realtime event feed drives live refreshes, while these durable inbox
    # rows let every relevant team member catch up after being offline. Staff
    # only receive notices for the request assigned to them; inactive accounts
    # and the actor are excluded.
    if "admin" in audiences:
        recipient_conditions = [User.role.in_(("admin", "super_admin", "manager"))]
        if request.assigned_to is not None:
            recipient_conditions.append(User.id == request.assigned_to)
        recipient_query = select(User).where(User.is_active.is_(True), or_(*recipient_conditions))
        recipients = db.scalars(recipient_query).all()
        title, body, kind = _admin_notice(event_type, payload)
        recipient_ids = [
            recipient.id for recipient in recipients
            if actor is None or recipient.id != actor.id
        ]
        notify_many(db, recipient_ids, title, body, kind=kind,
                    request_id=request.id, event_id=event_id)
    return request.version


@router.get("/events/cursor")
def event_cursor(db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Latest event id, used to start polling without replaying history."""
    return {"cursor": db.scalar(select(func.max(RealtimeEvent.id))) or 0}


@router.get("/events")
def list_events(
    after: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Return events newer than ``after`` that this user is allowed to see."""
    query = select(RealtimeEvent).where(RealtimeEvent.id > after)
    if user.role == "client":
        query = query.where(
            RealtimeEvent.audience == "client", RealtimeEvent.client_id == user.id
        )
    else:
        query = query.where(RealtimeEvent.audience == "admin")
        if user.role == "staff":
            query = query.where(RealtimeEvent.assigned_to == user.id)

    rows = db.scalars(query.order_by(RealtimeEvent.id.asc()).limit(limit)).all()
    return {
        "events": [
            {
                "id": row.id,
                "event_id": row.event_id,
                "type": row.type,
                "request_id": row.request_id,
                "version": row.request_version,
                "actor_id": row.actor_id,
                "payload": row.payload,
                "created_at": row.created_at,
            }
            for row in rows
        ],
        "cursor": rows[-1].id if rows else after,
    }
