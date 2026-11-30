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
from app.utils import notify

QUEUE_LABELS = {
    "video_editing": "Video editing queue",
    "social_media": "Social media queue",
    "advertising": "Advertising queue",
    "photo_editing": "Photo editing queue",
    "graphic_design": "Graphic design queue",
    "custom": "Custom services queue",
    "bulk_sms": "Bulk SMS review queue",
}
NOTIFY_ROLES = ("admin", "super_admin", "manager")


def queue_for(service_type: str) -> str:
    return QUEUE_LABELS.get(service_type, "Custom services queue")


def route_request(db: Session, request: ServiceRequest, actor: User) -> str:
    """Tag a freshly created request with its destination queue and notify operators."""
    queue = queue_for(request.service_type)
    data = dict(request.request_data or {})
    data["routed_queue"] = queue
    request.request_data = data

    for operator in db.scalars(select(User).where(User.role.in_(NOTIFY_ROLES))).all():
        notify(db, operator.id, f"New request in {queue}",
               f"{request.public_id} · {request.title} is waiting for review. Nothing has been started or sent.",
               kind="request", request_id=request.id)
    record(db, actor, "request_routed", "service_request", request.id, "", queue)
    return queue
