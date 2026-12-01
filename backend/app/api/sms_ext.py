from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import record
from app.db import get_db
from app.config import settings
from app.events import publish
from app.models import Message, SMSCampaign, ServiceRequest, SystemSetting, User
from app.security import current_user, require_roles
from app.sms_estimate import estimate_sms
from app.utils import normalize_nepali_phone, notify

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


def _notify_campaign_change(db, campaign, user, status, title, body):
    """Notify the owning client and publish a live event for a campaign decision."""
    req = db.get(ServiceRequest, campaign.request_id) if campaign else None
    if not req:
        return
    notify(db, req.client_id, title, body.format(public_id=req.public_id),
           kind="sms", request_id=req.id)
    publish(db, req, "campaign.status_updated", user,
            audiences=("client", "admin"), status=status, raw_status=True)


def _campaign_out(c):
    req = c.request
    return {"id": c.id, "request_id": c.request_id, "public_id": req.public_id if req else None,
            "client_id": req.client_id if req else None, "title": req.title if req else None,
            "message_text": c.message_text, "status": c.status,
            "recipient_count": len(c.recipients), "accepted_count": c.accepted_count,
            "invalid_count": c.invalid_count, "provider_response": c.provider_response,
            "execution_started_at": c.execution_started_at, "created_at": c.created_at,
            "estimate": (req.request_data or {}).get("sms_estimate"),
            "requested_send_at": (req.request_data or {}).get("requested_send_at")}


@router.post("/client/sms/validate")
def validate_sms(data: dict, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return estimate_sms(db, data.get("message_text") or "", data.get("recipients") or [])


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
    _notify_campaign_change(db, c, user, c.status, "Campaign paused",
                            "Campaign for {public_id} was paused.")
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
    _notify_campaign_change(db, c, user, c.status, "Campaign cancelled",
                            "Campaign for {public_id} was cancelled.")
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
    _notify_campaign_change(db, c, user, c.status, "Campaign reconciled",
                            "Campaign for {public_id} status is now " + data.status + ".")
    db.commit()
    return {"status": c.status, "recipients_updated": applied}


class SmsGatewayIn(BaseModel):
    protocol: str | None = None
    ip: str | None = None
    port: str | None = None
    token: str | None = None


def _gateway_setting(db: Session, key: str, value: str, user_id: int):
    row = db.scalar(select(SystemSetting).where(SystemSetting.key == key))
    if row:
        row.value = value
        row.updated_by = user_id
    else:
        db.add(SystemSetting(key=key, value=value, updated_by=user_id))


@router.get("/admin/sms-gateway")
def get_sms_gateway(db: Session = Depends(get_db),
                    user: User = Depends(require_roles("admin", "super_admin"))):
    from app.aakashsms import get_sms_gateway_config

    rows = {r.key: r.value for r in db.scalars(select(SystemSetting)).all()}
    protocol = (rows.get("sms_gateway_protocol") or "https").lower()
    ip = rows.get("sms_gateway_ip") or ""
    port = rows.get("sms_gateway_port") or ""
    token = rows.get("sms_gateway_token") or ""
    base_url, effective_token = get_sms_gateway_config(db)
    return {
        "protocol": protocol,
        "ip": ip,
        "port": port,
        "token_configured": bool(effective_token),
        "enabled": bool(effective_token and (ip or settings.aakash_sms_base_url)),
        "base_url": base_url,
    }


@router.patch("/admin/sms-gateway")
def update_sms_gateway(data: SmsGatewayIn, db: Session = Depends(get_db),
                      user: User = Depends(require_roles("admin", "super_admin"))):
    from app.aakashsms import get_sms_gateway_config

    if data.protocol is not None:
        protocol = data.protocol.strip().lower()
        if protocol not in {"http", "https"}:
            raise HTTPException(400, "Protocol must be http or https")
        _gateway_setting(db, "sms_gateway_protocol", protocol, user.id)
    if data.ip is not None:
        ip = data.ip.strip()
        if ip and (" " in ip or "/" in ip):
            raise HTTPException(400, "Gateway IP or URL must not contain spaces or paths")
        _gateway_setting(db, "sms_gateway_ip", ip, user.id)
    if data.port is not None:
        port = data.port.strip()
        if port and not port.isdigit():
            raise HTTPException(400, "Port must be numeric")
        _gateway_setting(db, "sms_gateway_port", port, user.id)
    if data.token is not None and data.token.strip():
        _gateway_setting(db, "sms_gateway_token", data.token.strip(), user.id)

    db.commit()
    record(db, user, "sms_gateway_updated", "system_setting", 0)
    db.commit()

    rows = {r.key: r.value for r in db.scalars(select(SystemSetting)).all()}
    base_url, effective_token = get_sms_gateway_config(db)
    return {
        "protocol": (rows.get("sms_gateway_protocol") or "https").lower(),
        "ip": rows.get("sms_gateway_ip") or "",
        "port": rows.get("sms_gateway_port") or "",
        "token_configured": bool(effective_token),
        "enabled": bool(effective_token and ((rows.get("sms_gateway_ip") or "").strip() or settings.aakash_sms_base_url)),
        "base_url": base_url,
    }


@router.get("/admin/sms/batches")
def sms_batches(db: Session = Depends(get_db), user: User = Depends(require_roles(*MANAGE))):
    rows = db.scalars(select(SMSCampaign).order_by(SMSCampaign.created_at.desc()).limit(200)).all()
    return [_campaign_out(c) for c in rows]

