"""Cross-queue workflow board for the operations team."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session, aliased

from app.db import get_db
from app.catalog import LEGACY_STATUS_ALIASES, SERVICE_QUEUES, canonical_status, queue_key_for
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
    skip: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=500),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    """Cross-queue workflow board. Staff see only their assigned work."""
    keys = queue_keys(db)
    assignee = aliased(User)
    query = (
        select(ServiceRequest, User.name, assignee.name)
        .join(User, ServiceRequest.client_id == User.id)
        .outerjoin(assignee, ServiceRequest.assigned_to == assignee.id)
    )
    if user.role == "staff":
        query = query.where(ServiceRequest.assigned_to == user.id)
    if status:
        candidates = [status] + [
            legacy for legacy, canonical in LEGACY_STATUS_ALIASES.items()
            if canonical == status
        ]
        query = query.where(ServiceRequest.status.in_(candidates))
    if service_type:
        query = query.where(ServiceRequest.service_type == service_type)
    if queue_key:
        matching_types = [service for service, key in keys.items() if key == queue_key]
        if not matching_types:
            matching_types = [service for service in SERVICE_QUEUES if service["key"] == queue_key]
            matching_types = [item["service_type"] for item in matching_types]
        query = query.where(ServiceRequest.service_type.in_(matching_types))
    if q and q.strip():
        needle = q.strip().lower()
        matching_queue_types = [
            service for service, key in keys.items()
            if needle in queue_label(key).lower()
        ]
        query = query.where(or_(
            func.lower(ServiceRequest.public_id).contains(needle, autoescape=True),
            func.lower(ServiceRequest.title).contains(needle, autoescape=True),
            func.lower(ServiceRequest.service_type).contains(needle, autoescape=True),
            func.lower(User.name).contains(needle, autoescape=True),
            ServiceRequest.service_type.in_(matching_queue_types),
        ))
    rows = db.execute(
        query.order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc())
        .offset(skip).limit(limit)
    ).all()
    output = []
    for request, client_name, assignee_name in rows:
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
            "client": client_name,
            "client_id": request.client_id,
            "assigned_to": request.assigned_to,
            "assignee": assignee_name,
            "quote_amount": request.quote_amount,
            "quote_currency": request.quote_currency,
            "created_at": request.created_at,
            "updated_at": request.updated_at,
        })
    return output
