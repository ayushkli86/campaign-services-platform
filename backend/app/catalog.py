"""Canonical request statuses and service queues.

Single source of truth for the vocabulary in docs/ARCHITECTURE.md. Legacy
statuses are aliased for transitions only; the flows themselves are migrated
in later phases, so existing records keep working unchanged.
"""

from __future__ import annotations

REQUEST_STATUSES = (
    {"key": "submitted", "label": "Submitted", "updated_by": "System", "meaning": "Request received"},
    {"key": "queued", "label": "Queued", "updated_by": "System", "meaning": "Added to service queue"},
    {"key": "under_review", "label": "Under Review", "updated_by": "Admin", "meaning": "Reviewing requirements"},
    {"key": "information_required", "label": "Information Required", "updated_by": "Admin", "meaning": "Waiting for client"},
    {"key": "working", "label": "Working", "updated_by": "Admin / staff", "meaning": "Work started"},
    {"key": "internal_review", "label": "Internal Review", "updated_by": "Staff / admin", "meaning": "Quality check"},
    {"key": "client_review", "label": "Client Review", "updated_by": "Admin", "meaning": "Draft available for client"},
    {"key": "revision_requested", "label": "Revision Requested", "updated_by": "Client / admin", "meaning": "Changes needed"},
    {"key": "on_hold", "label": "On Hold", "updated_by": "Authorized admin", "meaning": "Temporarily paused"},
    {"key": "finished", "label": "Finished", "updated_by": "Authorized admin", "meaning": "Final work delivered"},
    {"key": "rejected", "label": "Rejected", "updated_by": "Admin", "meaning": "Request rejected"},
    {"key": "cancelled", "label": "Cancelled", "updated_by": "Authorized user", "meaning": "Request cancelled"},
)

SERVICE_QUEUES = (
    {"key": "sms", "service_type": "bulk_sms", "label": "SMS Queue"},
    {"key": "video", "service_type": "video_editing", "label": "Video Editing Queue"},
    {"key": "design", "service_type": "graphic_design", "label": "Design Queue"},
    {"key": "photo", "service_type": "photo_editing", "label": "Photo Editing Queue"},
    {"key": "social_media", "service_type": "social_media", "label": "Social Media Queue"},
    {"key": "custom", "service_type": "custom", "label": "Custom Services Queue"},
)

# Values already used by the current flows map to their target equivalent.
# Unknown values pass through untouched so nothing is silently discarded.
LEGACY_STATUS_ALIASES = {
    "awaiting_review": "under_review",
    "awaiting_quote": "under_review",
    "approved": "working",
    "in_progress": "working",
    "awaiting_client_approval": "client_review",
    "completed": "finished",
}

STATUS_KEYS = frozenset(item["key"] for item in REQUEST_STATUSES)
QUEUE_KEYS = frozenset(item["key"] for item in SERVICE_QUEUES)


def canonical_status(value: str) -> str:
    """Return the target status key for a stored legacy value."""
    return LEGACY_STATUS_ALIASES.get(value, value)


def queue_key_for(service_type: str) -> str:
    """Return the single queue a service type belongs to; unknown work is custom."""
    for queue in SERVICE_QUEUES:
        if queue["service_type"] == service_type:
            return queue["key"]
    if service_type == "advertising":
        return "social_media"
    return "custom"
