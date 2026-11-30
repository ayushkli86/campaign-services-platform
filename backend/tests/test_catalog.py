"""Phase 1 foundation: one canonical status/queue catalog for all three areas."""

from sqlalchemy import select

from conftest import TestSession

from app.bootstrap import ensure_defaults
from app.catalog import (
    REQUEST_STATUSES,
    SERVICE_QUEUES,
    canonical_status,
    queue_key_for,
)
from app.models import ServiceCategory

EXPECTED_STATUS_KEYS = [
    "submitted",
    "queued",
    "under_review",
    "information_required",
    "working",
    "internal_review",
    "client_review",
    "revision_requested",
    "on_hold",
    "finished",
    "rejected",
    "cancelled",
]

EXPECTED_QUEUE_KEYS = ["sms", "video", "design", "photo", "social_media", "custom"]


def test_catalog_endpoint_is_public_and_returns_canonical_statuses(client):
    response = client.get("/api/v1/catalog")
    assert response.status_code == 200, response.text
    body = response.json()
    assert [s["key"] for s in body["statuses"]] == EXPECTED_STATUS_KEYS
    assert all(set(s) == {"key", "label", "updated_by", "meaning"} for s in body["statuses"])
    assert [q["key"] for q in body["queues"]] == EXPECTED_QUEUE_KEYS


def test_status_metadata_names_the_updater(client):
    statuses = {s["key"]: s for s in client.get("/api/v1/catalog").json()["statuses"]}
    assert statuses["submitted"]["updated_by"] == "System"
    assert statuses["under_review"]["updated_by"] == "Admin"
    assert statuses["working"]["updated_by"] == "Admin / staff"
    assert statuses["finished"]["updated_by"] == "Authorized admin"


def test_service_queues_are_attached_to_service_types(client):
    queues = {q["key"]: q for q in client.get("/api/v1/catalog").json()["queues"]}
    assert queues["sms"]["service_type"] == "bulk_sms"
    assert queues["video"]["service_type"] == "video_editing"
    assert queues["design"]["service_type"] == "graphic_design"
    assert queues["photo"]["service_type"] == "photo_editing"
    assert queues["social_media"]["service_type"] == "social_media"
    assert queues["custom"]["service_type"] == "custom"


def test_legacy_request_statuses_alias_to_canonical_keys():
    assert canonical_status("in_progress") == "working"
    assert canonical_status("completed") == "finished"
    assert canonical_status("awaiting_review") == "under_review"
    assert canonical_status("awaiting_client_approval") == "client_review"
    assert canonical_status("finished") == "finished"  # already canonical
    assert canonical_status("not_a_status") == "not_a_status"  # untouched


def test_queue_key_for_every_service_type_and_unknown():
    assert queue_key_for("bulk_sms") == "sms"
    assert queue_key_for("video_editing") == "video"
    assert queue_key_for("graphic_design") == "design"
    assert queue_key_for("photo_editing") == "photo"
    assert queue_key_for("social_media") == "social_media"
    assert queue_key_for("advertising") == "social_media"
    assert queue_key_for("future_service") == "custom"


def test_bootstrap_backfills_missing_queue_keys_without_overwriting():
    with TestSession() as db:
        row = db.scalar(select(ServiceCategory).where(ServiceCategory.type == "video_editing"))
        assert row is not None
        assert row.queue_key == "video"
        row.queue_key = ""
        db.commit()
        ensure_defaults(db)
        db.refresh(row)
        assert row.queue_key == "video"

        row.queue_key = "custom-override"
        db.commit()
        ensure_defaults(db)
        db.refresh(row)
        assert row.queue_key == "custom-override"  # operator choice is preserved

        row.queue_key = "video"  # leave shared test data as other suites expect
        db.commit()
