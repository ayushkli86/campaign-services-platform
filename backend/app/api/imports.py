"""Bulk import endpoints: recipient lists and multi-photo uploads.

Every endpoint here is read-only with respect to external providers: importing
a list never sends SMS, publishes social posts or launches ads.
"""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import contacts
from app.api.files import _client_request, _out, _prepare, _store
from app.audit import record
from app.config import settings
from app.db import get_db
from app.models import Message, SMSCampaign, ServiceRequest, User
from app.catalog import canonical_status
from app.workflow_states import TERMINAL_STAGES
from app.security import current_user, require_roles
from app.utils import notify, notify_many

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager")
# A campaign may only be edited before it reaches the provider.
UNSENT_STATUSES = {
    "awaiting_review", "validation_failed", "awaiting_quote",
    "awaiting_client_approval", "awaiting_payment", "approved",
    "ready_to_send", "paused",
}
IMPORT_LIMIT_BYTES = 5 * 1024 * 1024


@router.post("/client/sms/import")
def import_sms_recipients(
    upload: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Parse a CSV/XLSX recipient file. Returns numbers for review; sends nothing."""
    data = upload.file.read(IMPORT_LIMIT_BYTES + 1)
    if len(data) > IMPORT_LIMIT_BYTES:
        raise HTTPException(413, "Recipient file exceeds the 5 MB limit")
    if not data:
        raise HTTPException(400, "Empty file")
    parsed = contacts.parse_contacts(upload.filename or "", data)
    record(db, user, "sms_recipients_parsed", "sms_import", 0,
           "", f"accepted={len(parsed.recipients)}")
    db.commit()
    return parsed.as_dict()


@router.post("/admin/sms-campaigns/{campaign_id}/import")
def import_campaign_recipients(
    campaign_id: int,
    upload: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    """Append imported recipients to an unsent campaign. Never starts sending."""
    campaign = db.scalar(
        select(SMSCampaign).where(SMSCampaign.id == campaign_id).with_for_update()
    )
    if not campaign:
        raise HTTPException(404, "Campaign not found")
    if campaign.status not in UNSENT_STATUSES:
        raise HTTPException(
            409,
            "Recipients cannot be changed after submission has started",
        )
    if campaign.status == "paused":
        sent_or_unknown = db.scalar(
            select(Message.id).where(
                Message.campaign_id == campaign.id,
                Message.status.notin_(["queued", "paused", "invalid", "duplicate", "cancelled"]),
            ).limit(1)
        )
        if sent_or_unknown is not None:
            raise HTTPException(409, "Recipients cannot be changed on a paused campaign with submitted or uncertain messages")
    data = upload.file.read(IMPORT_LIMIT_BYTES + 1)
    if len(data) > IMPORT_LIMIT_BYTES:
        raise HTTPException(413, "Recipient file exceeds the 5 MB limit")
    parsed = contacts.parse_contacts(upload.filename or "", data)
    if parsed.error:
        raise HTTPException(400, parsed.error)

    existing = list(campaign.recipients or [])
    existing_set = set(existing)
    added = []
    for number in parsed.recipients:
        if number not in existing_set:
            added.append(number)
            existing_set.add(number)
    for number in added:
        db.add(Message(campaign_id=campaign.id, recipient=number, status="queued"))
    # Preserve the existing delivery order and append new numbers in file order.
    campaign.recipients = existing + added
    campaign.accepted_count = len(campaign.recipients)
    campaign.invalid_count = (campaign.invalid_count or 0) + len(parsed.invalid) + len(parsed.duplicates)

    request = db.get(ServiceRequest, campaign.request_id)
    if request:
        request_data = dict(request.request_data or {})
        request_data["recipient_count"] = len(campaign.recipients)
        request.request_data = request_data
        notify(db, request.client_id, "Recipients updated",
               f"{len(added)} numbers were added to {request.public_id}. Nothing has been sent.",
               kind="sms", request_id=request.id)
    record(db, user, "sms_recipients_imported", "sms_campaign", campaign.id,
           str(len(existing)), str(len(campaign.recipients)))
    db.commit()
    return {"status": campaign.status, "added": len(added),
            "recipient_count": len(campaign.recipients),
            "invalid_count": campaign.invalid_count,
            "skipped_duplicates": len(parsed.recipients) - len(added),
            "note": "Recipients were added only. No SMS has been sent."}


@router.post("/client/files/bulk", status_code=201)
def bulk_photo_upload(
    request_id: int,
    uploads: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Upload a batch of source photos for an existing client request."""
    request = _client_request(db, request_id, user.id)
    if canonical_status(request.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot receive new source files")
    if not uploads:
        raise HTTPException(400, "No files were selected")
    if len(uploads) > 50:
        raise HTTPException(400, "A maximum of 50 files can be uploaded at once")

    # Validate every file first, then persist the complete batch as one unit.
    prepared = []
    saved = []
    total_size = 0
    try:
        for upload in uploads:
            safe_name, temporary_path, size = _prepare(upload)
            prepared.append((upload, safe_name, temporary_path, size))
            total_size += size
            if total_size > settings.max_upload_bytes:
                raise HTTPException(
                    413,
                    "Combined upload exceeds the configured batch size limit",
                )

        for _, safe_name, temporary_path, size in prepared:
            saved.append(
                _store(db, safe_name, temporary_path, size, request.id, user, "source")
            )

        recipients = db.scalars(
            select(User).where(User.role.in_(["admin", "super_admin", "manager"]))
        ).all()
        notify_many(db, [who.id for who in recipients], "New photo batch",
                    f"{len(saved)} files uploaded for {request.public_id}",
                    kind="file", request_id=request.id)
        record(db, user, "photos_uploaded", "service_request", request.id,
               "", f"count={len(saved)}")
        db.commit()
    except Exception:
        db.rollback()
        for _, _, temporary_path, _ in prepared:
            temporary_path.unlink(missing_ok=True)
        for attachment in saved:
            (Path(settings.upload_dir) / attachment.storage_name).unlink(missing_ok=True)
        raise
    return [_out(attachment) for attachment in saved]
