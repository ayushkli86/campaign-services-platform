"""Central request engine: IDs, service classification and queue assignment.

Every client request, including bulk SMS, goes through this module. Queue keys
come from the service catalog, so adding a service or changing its destination
is a data change rather than a code change.
"""

from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.catalog import SERVICE_QUEUES, queue_key_for as catalog_queue_key_for
from app.models import ServiceCategory, ServiceRequest

# Module-level so tests can simulate an ID collision deterministically.
new_id = uuid.uuid4


def queue_label(queue_key: str) -> str:
    for queue in SERVICE_QUEUES:
        if queue["key"] == queue_key:
            return queue["label"]
    return next(queue["label"] for queue in SERVICE_QUEUES if queue["key"] == "custom")


def queue_keys(db: Session) -> dict[str, str]:
    """All service types mapped to their canonical queue key."""
    return {
        row.type: row.queue_key or catalog_queue_key_for(row.type)
        for row in db.scalars(select(ServiceCategory)).all()
    }


def route_key_for(db: Session, service_type: str) -> str:
    key = queue_keys(db).get(service_type)
    return key if key else catalog_queue_key_for(service_type)


def classify(db: Session, service_type: str) -> ServiceCategory:
    category = db.scalar(select(ServiceCategory).where(
        ServiceCategory.type == service_type, ServiceCategory.is_active.is_(True)))
    if not category:
        raise HTTPException(400, "Unknown or inactive service")
    return category


def new_request_id(db: Session, service_type: str) -> str:
    """Generate an unused public reference; uniqueness is also DB-enforced."""
    prefix = "SMS" if service_type == "bulk_sms" else "REQ"
    while True:
        candidate = f"{prefix}-{new_id().hex[:10].upper()}"
        if not db.scalar(select(ServiceRequest.id).where(ServiceRequest.public_id == candidate)):
            return candidate
