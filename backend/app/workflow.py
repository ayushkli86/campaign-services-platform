"""Client-request routing into the operations queues.

Routing only records where a request belongs and notifies operators. It never
assigns work to a person, changes a request into a paid/completed state, sends
SMS, or performs any external publishing action. Those remain explicit admin
operations on their own endpoints.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import record
from app.models import ServiceRequest, User
from app.request_engine import queue_label, route_key_for
from app.utils import notify

NOTIFY_ROLES = ("admin", "super_admin", "manager")


def queue_for(db: Session, service_type: str) -> str:
    """Canonical queue label for a service type, based on the catalog."""
    return queue_label(route_key_for(db, service_type))


def route_request(db: Session, request: ServiceRequest, actor: User) -> str:
    """Tag a freshly created request with its destination queue and notify operators."""
    key = route_key_for(db, request.service_type)
    queue = queue_label(key)
    data = dict(request.request_data or {})
    data["queue_key"] = key
    data["routed_queue"] = queue
    request.request_data = data

    for operator in db.scalars(select(User).where(User.role.in_(NOTIFY_ROLES))).all():
        notify(db, operator.id, f"New request in {queue}",
               f"{request.public_id} · {request.title} is waiting for review. Nothing has been started or sent.",
               kind="request", request_id=request.id)
    record(db, actor, "request_routed", "service_request", request.id, "", key)
    return queue
