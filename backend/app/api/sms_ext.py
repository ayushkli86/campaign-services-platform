from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import record
from app.db import get_db
from app.models import Message, SMSCampaign, ServiceRequest, User
from app.security import current_user, require_roles
from app.utils import normalize_nepali_phone, notify, sms_encoding

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager")


class ReconcileIn(BaseModel):
    results: list[dict] = Field(min_length=1)
    status: str = Field(default="delivery_confirmed", pattern="^(delivery_confirmed|delivery_failed|partially_delivered)$")


def _client_campaign(db, campaign_id, user_id):
    c = db.get(SMSCampaign, campaign_id)
    req = db.get(ServiceRequest, c.request_id) if c else None
    if not c or not req or req.client_id != user_id:
        raise HTTPException(404, "Campaign not found")
    return c


def _campaign_out(c):
    req = c.request
    return {"id": c.id, "request_id": c.request_id, "public_id": req.public_id if req else None,
            "client_id": req.client_id if req else None, "title": req.title if req else None,
            "message_text": c.message_text, "status": c.status,
            "recipient_count": len(c.recipients), "accepted_count": c.accepted_count,
            "invalid_count": c.invalid_count, "provider_response": c.provider_response,
            "execution_started_at": c.execution_started_at, "created_at": c.created_at}


@router.post("/client/sms/validate")
def validate_sms(data: dict, user: User = Depends(current_user)):
    recipients = data.get("recipients") or []
    text = data.get("message_text") or ""
    encoding, segments, credits = sms_encoding(text)
    valid, invalid, duplicates, seen = [], [], [], set()
    for raw in recipients:
        number = normalize_nepali_phone(str(raw))
        if not number:
            invalid.append(str(raw))
        elif number in seen:
            duplicates.append(number)
        else:
            seen.add(number)
            valid.append(number)
    return {"encoding": encoding, "segments": segments, "credits_per_recipient": credits,
            "estimated_credits": credits * len(valid), "valid_count": len(valid),
            "invalid_count": len(invalid), "duplicate_count": len(duplicates),
            "valid": valid, "invalid": invalid, "duplicates": duplicates}


def _recipient_rows(db, campaign_id):
    return db.scalars(select(Message).where(Message.campaign_id == campaign_id)
                      .order_by(Message.id)).all()


@router.get("/client/sms/campaigns/{campaign_id}/recipients")
def client_recipients(campaign_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    _client_campaign(db, campaign_id, user.id)
    rows = _recipient_rows(db, campaign_id)
    return [{"id": m.id, "recipient": m.recipient, "status": m.status,
             "provider_id": m.provider_id, "error": m.error} for m in rows]


@router.get("/admin/sms-campaigns/{campaign_id}/recipients")
def admin_recipients(campaign_id: int, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    rows = _recipient_rows(db, campaign_id)
    return [{"id": m.id, "recipient": m.recipient, "status": m.status,
             "provider_id": m.provider_id, "error": m.error} for m in rows]


@router.post("/admin/sms-campaigns/{campaign_id}/recipients/clean")
def clean_recipients(campaign_id: int, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    c = db.get(SMSCampaign, campaign_id)
    if not c:
        raise HTTPException(404, "Campaign not found")
    if c.status not in {"awaiting_review", "validation_failed", "approved"}:
        raise HTTPException(409, "Recipients can only be cleaned before submission")
    valid, invalid, dupes, seen = [], [], [], set()
    for raw in c.recipients:
        number = normalize_nepali_phone(str(raw))
        if not number:
            invalid.append(str(raw))
        elif number in seen:
            dupes.append(number)
        else:
            seen.add(number)
            valid.append(number)
    c.recipients = valid
    c.accepted_count = len(valid)
    c.invalid_count = len(invalid) + len(dupes)
    if invalid or dupes:
        c.status = "validation_failed" if not valid else c.status
    for m in _recipient_rows(db, campaign_id):
        if m.recipient in invalid:
            m.status = "invalid"
        elif m.recipient in dupes:
            m.status = "duplicate"
    record(db, user, "recipients_cleaned", "sms_campaign", c.id,
           str(len(c.recipients)), str(len(valid)))
    db.commit()
    return {"valid": len(valid), "invalid": len(invalid), "duplicates": len(dupes),
            "status": c.status}


@router.post("/admin/sms-campaigns/{campaign_id}/pause")
def pause_campaign(campaign_id: int, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(*MANAGE))):
    c = db.get(SMSCampaign, campaign_id)
    if not c or c.status not in {"approved", "ready_to_send", "submitting", "submitted"}:
        raise HTTPException(409, "Campaign cannot be paused in its current state")
    c.status = "paused"
    for m in _recipient_rows(db, campaign_id):
        if m.status in {"queued", "submitting"}:
            m.status = "paused"
    record(db, user, "sms_paused", "sms_campaign", c.id)
    db.commit()
    return {"status": "paused", "note": "Only unsent recipients were paused."}


@router.post("/admin/sms-campaigns/{campaign_id}/cancel")
def cancel_campaign(campaign_id: int, db: Session = Depends(get_db),
                    user: User = Depends(require_roles(*MANAGE))):
    c = db.get(SMSCampaign, campaign_id)
    if not c or c.status in {"completed", "delivery_confirmed"}:
        raise HTTPException(409, "Completed campaigns cannot be cancelled")
    c.status = "cancelled"
    for m in _recipient_rows(db, campaign_id):
        if m.status in {"queued", "submitting", "paused"}:
            m.status = "cancelled"
    record(db, user, "sms_cancelled", "sms_campaign", c.id)
    db.commit()
    return {"status": "cancelled", "note": "Only unsent recipients were cancelled."}


@router.post("/admin/sms-campaigns/{campaign_id}/reconcile")
def reconcile(campaign_id: int, data: ReconcileIn, db: Session = Depends(get_db),
              user: User = Depends(require_roles(*MANAGE))):
    """Manual reconciliation of an unknown submission using provider-supplied data.

    Nothing is invented: each result must be supplied by the operator from the
    provider's report. No send is attempted here.
    """
    c = db.get(SMSCampaign, campaign_id)
    if not c or c.status not in {"unknown", "submitted", "partially_delivered"}:
        raise HTTPException(409, "Only submitted or unknown campaigns can be reconciled")
    by_recipient = {}
    for item in data.results:
        recipient = normalize_nepali_phone(str(item.get("recipient", "")))
        if not recipient:
            raise HTTPException(400, "Reconciliation contains an invalid recipient")
        by_recipient[recipient] = item
    applied = 0
    for m in _recipient_rows(db, campaign_id):
        item = by_recipient.get(m.recipient)
        if not item:
            continue
        m.status = str(item.get("status", "unknown"))
        m.provider_id = str(item.get("provider_id") or "")[:120] or None
        m.error = str(item.get("error") or "")
        applied += 1
    c.status = data.status
    c.provider_response = {"reconciled_by": user.id, "results": data.results}
    record(db, user, "sms_reconciled", "sms_campaign", c.id, "unknown", data.status)
    if c.request:
        notify(db, c.request.client_id, "Campaign reconciled",
               f"Campaign {c.request.public_id} status is now {data.status}.",
               kind="sms", request_id=c.request_id)
    db.commit()
    return {"status": c.status, "recipients_updated": applied}


@router.get("/admin/sms/batches")
def sms_batches(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    rows = db.scalars(select(SMSCampaign).order_by(SMSCampaign.created_at.desc()).limit(200)).all()
    return [_campaign_out(c) for c in rows]
