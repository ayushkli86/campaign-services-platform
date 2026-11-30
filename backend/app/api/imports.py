"""Bulk import endpoints: recipient lists and multi-photo uploads.

Every endpoint here is read-only with respect to external providers: importing
a list never sends SMS, publishes social posts or launches ads.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import contacts
from app.api.files import _out, _prepare, _store
from app.audit import record
from app.config import settings
from app.db import get_db
from app.models import Message, SMSCampaign, ServiceRequest, User
from app.security import current_user, require_roles
from app.utils import notify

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
async def import_sms_recipients(
    upload: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Parse a CSV/XLSX recipient file. Returns numbers for review; sends nothing."""
    data = await upload.read(IMPORT_LIMIT_BYTES + 1)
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
async def import_campaign_recipients(
    campaign_id: int,
    upload: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGE)),
):
    """Append imported recipients to an unsent campaign. Never starts sending."""
    campaign = db.get(SMSCampaign, campaign_id)
    if not campaign:
        raise HTTPException(404, "Campaign not found")
    if campaign.status not in UNSENT_STATUSES:
        raise HTTPException(
            409,
            "Recipients cannot be changed after submission has started",
        )
    data = await upload.read(IMPORT_LIMIT_BYTES + 1)
    if len(data) > IMPORT_LIMIT_BYTES:
        raise HTTPException(413, "Recipient file exceeds the 5 MB limit")
    parsed = contacts.parse_contacts(upload.filename or "", data)
    if parsed.error:
        raise HTTPException(400, parsed.error)

    existing = set(campaign.recipients or [])
    added = [number for number in parsed.recipients if number not in existing]
    for number in added:
        db.add(Message(campaign_id=campaign.id, recipient=number, status="queued"))
    campaign.recipients = list(existing) + added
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
async def bulk_photo_upload(
    request_id: int,
    uploads: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Upload a batch of source photos for an existing client request."""
    request = db.get(ServiceRequest, request_id)
    if not request or request.client_id != user.id:
        raise HTTPException(404, "Request not found")
    if not uploads:
        raise HTTPException(400, "No files were selected")
    if len(uploads) > 50:
        raise HTTPException(400, "A maximum of 50 files can be uploaded at once")

    # Validate every file first: a bad file in the batch must not leave
    # partially uploaded bytes in private storage or half a batch in the DB.
    prepared = []
    for upload in uploads:
        safe_name, content = await _prepare(upload)
        prepared.append((upload, safe_name, content))
    saved = [
        _store(db, safe_name, content, upload, request.id, user, "source")
        for upload, safe_name, content in prepared
    ]
    for who in db.scalars(
        select(User).where(User.role.in_(["admin", "super_admin", "manager"]))
    ).all():
        notify(db, who.id, "New photo batch",
               f"{len(saved)} files uploaded for {request.public_id}",
               kind="file", request_id=request.id)
    record(db, user, "photos_uploaded", "service_request", request.id,
           "", f"count={len(saved)}")
    db.commit()
    return [_out(attachment) for attachment in saved]
