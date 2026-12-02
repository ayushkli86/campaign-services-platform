"""Canonical work-processing stages and role guards for service requests.

SMS campaign statuses are deliberately separate and are not handled here.
Legacy status values are accepted at the API boundary but are always stored
and returned using the canonical vocabulary from ``app.catalog``.
"""

from __future__ import annotations

from fastapi import HTTPException

from app.catalog import STATUS_KEYS, canonical_status

TERMINAL_STAGES = frozenset({"finished", "rejected", "cancelled"})
STAFF_STAGES = frozenset({
    "under_review", "information_required", "working",
    "internal_review", "revision_requested", "on_hold",
})


def canonical_stage(value: str) -> str:
    target = canonical_status(value)
    if target not in STATUS_KEYS:
        raise HTTPException(400, "Invalid status")
    return target


def validate_change(current: str, requested: str, role: str) -> str:
    """Resolve a requested stage and enforce who may move work into it."""
    target = canonical_stage(requested)
    if canonical_status(current) in TERMINAL_STAGES:
        raise HTTPException(409, "This request is in a final stage")
    if role == "staff" and target not in STAFF_STAGES:
        raise HTTPException(403, "Staff cannot move a request to this stage")
    if target == "finished" and role not in {"admin", "super_admin", "manager"}:
        raise HTTPException(403, "Only admin or manager can finish projects")
    return target
