"""Cross-queue workflow board for the operations team."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.catalog import canonical_status, queue_key_for
from app.models import ServiceRequest, User
from app.request_engine import queue_keys, queue_label
from app.security import require_roles

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager", "staff")


@router.get("/admin/workflows")
def workflows(
    status: str | None = Query(default=None),
    service_type: str | None = Query(default=None),
    queue_key: str | None = Query(default=None),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    """All client requests in one queue view. Staff see only their assignments."""
    query = select(ServiceRequest)
    if user.role == "staff":
        query = query.where(ServiceRequest.assigned_to == user.id)
    if status:
        query = query.where(ServiceRequest.status == status)
    if service_type:
        query = query.where(ServiceRequest.service_type == service_type)
    rows = db.scalars(query.order_by(ServiceRequest.created_at.desc()).limit(500)).all()
    # Queue membership is derived from the live catalog, including for older
    # requests whose stored label predates the canonical queue names.
    keys = queue_keys(db)

    output = []
    for request in rows:
        client = db.get(User, request.client_id)
        assignee = db.get(User, request.assigned_to) if request.assigned_to else None
        key = keys.get(request.service_type, queue_key_for(request.service_type))
        output.append({
            "id": request.id,
            "public_id": request.public_id,
            "title": request.title,
            "service_type": request.service_type,
            "queue_key": key,
            "queue": queue_label(key),
            "status": canonical_status(request.status),
            "priority": request.priority,
            "client": client.name if client else None,
            "client_id": request.client_id,
            "assigned_to": request.assigned_to,
            "assignee": assignee.name if assignee else None,
            "quote_amount": request.quote_amount,
            "quote_currency": request.quote_currency,
            "created_at": request.created_at,
            "updated_at": request.updated_at,
        })
    if queue_key:
        output = [row for row in output if row["queue_key"] == queue_key]
    if q:
        needle = q.strip().lower()
        output = [row for row in output if any(needle in str(value or "").lower() for value in (
            row["public_id"], row["title"], row["client"], row["service_type"], row["queue"]))]
    return output
