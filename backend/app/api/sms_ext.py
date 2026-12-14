import ipaddress
import re
import unicodedata
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.audit import record
from app.db import SessionLocal, get_db
from app.config import settings
from app.events import publish
from app.models import Message, SMSCampaign, ServiceRequest, SystemSetting, User
from app.security import current_user, require_roles
from app.schemas import SMSValidateIn
from app.sms_estimate import estimate_sms
from app.utils import normalize_nepali_phone, notify

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager")


class ReconcileRecipientIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recipient: str = Field(min_length=7, max_length=30)
    status: str = Field(pattern="^(delivery_confirmed|delivery_failed|unknown)$")
    provider_id: str = Field(default="", max_length=120)
    error: str = Field(default="", max_length=1000)


class ReconcileIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    results: list[ReconcileRecipientIn] = Field(min_length=1, max_length=10000)
    status: str = Field(default="delivery_confirmed", pattern="^(delivery_confirmed|delivery_failed|partially_delivered)$")


class TestSmsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recipient: str = Field(min_length=7, max_length=30)
    message_text: str = Field(min_length=1, max_length=5000)


def _test_sms_provider():
    """Read gateway settings in a worker thread; never query SQLAlchemy in ASGI."""
    with SessionLocal() as db:
        from app.aakashsms import AakashSMS
        return AakashSMS.from_db(db)


def _record_test_sms(user_id: int, recipient: str, succeeded: bool) -> None:
    """Persist the test-send audit event using an isolated worker-thread session."""
    with SessionLocal() as db:
        from app.models import User
        actor = db.get(User, user_id)
        if actor is None:
            return
        record(
            db, actor,
            "sms_test_submitted" if succeeded else "sms_test_failed",
            "sms_test", 0, "", f"recipient ending {recipient[-4:]}",
            "success" if succeeded else "failed",
        )
        db.commit()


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
def validate_sms(data: SMSValidateIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return estimate_sms(db, data.message_text, data.recipients)


@router.post("/admin/sms/test")
async def send_test_sms(data: TestSmsIn,
                        user: User = Depends(require_roles("admin", "super_admin"))):
    """Send one explicitly requested test message to one validated number."""
    recipient = normalize_nepali_phone(data.recipient)
    if not recipient:
        raise HTTPException(400, "Enter a valid Nepali mobile number")
    if not data.message_text.strip():
        raise HTTPException(400, "Message cannot be empty")
    try:
        provider = await run_in_threadpool(_test_sms_provider)
        result = await provider.send([recipient], data.message_text)
    except Exception:
        # Do not expose provider payloads, tokens, or gateway internals to the UI.
        await run_in_threadpool(_record_test_sms, user.id, recipient, False)
        raise HTTPException(502, "Test SMS submission failed. Check gateway configuration and provider status.")
    await run_in_threadpool(_record_test_sms, user.id, recipient, True)
    return {"status": "submitted", "note": "Test message submitted to the provider. Delivery is not confirmed."}


def _recipient_rows(db, campaign_id, skip: int = 0, limit: int = 100):
    return db.scalars(select(Message).where(Message.campaign_id == campaign_id)
                      .order_by(Message.id).offset(skip).limit(limit)).all()


@router.get("/client/sms/campaigns/{campaign_id}/recipients")
def client_recipients(campaign_id: int, skip: int = 0, limit: int = 100,
                      db: Session = Depends(get_db), user: User = Depends(current_user)):
    if skip < 0 or not 1 <= limit <= 500:
        raise HTTPException(422, "skip must be non-negative and limit must be between 1 and 500")
    _client_campaign(db, campaign_id, user.id)
    rows = _recipient_rows(db, campaign_id, skip, limit)
    return [{"id": m.id, "recipient": m.recipient, "status": m.status} for m in rows]


@router.get("/admin/sms-campaigns/{campaign_id}/recipients")
def admin_recipients(campaign_id: int, skip: int = 0, limit: int = 100,
                     db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    if skip < 0 or not 1 <= limit <= 500:
        raise HTTPException(422, "skip must be non-negative and limit must be between 1 and 500")
    rows = _recipient_rows(db, campaign_id, skip, limit)
    return [{"id": m.id, "recipient": m.recipient, "status": m.status,
             "provider_id": m.provider_id, "error": m.error} for m in rows]


@router.post("/admin/sms-campaigns/{campaign_id}/recipients/clean")
def clean_recipients(campaign_id: int, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(*MANAGE))):
    c = db.scalar(
        select(SMSCampaign).where(SMSCampaign.id == campaign_id).with_for_update()
    )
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
    c = db.scalar(
        select(SMSCampaign).where(SMSCampaign.id == campaign_id).with_for_update()
    )
    if not c or c.status not in {"approved", "ready_to_send"}:
        raise HTTPException(409, "Only approved campaigns that have not started submission can be paused")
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
    c = db.scalar(
        select(SMSCampaign).where(SMSCampaign.id == campaign_id).with_for_update()
    )
    cancellable_states = {
        "awaiting_review", "validation_failed", "awaiting_quote",
        "awaiting_client_approval", "awaiting_payment", "approved",
        "ready_to_send", "paused",
    }
    if not c or c.status not in cancellable_states:
        raise HTTPException(409, "Campaign cannot be cancelled after provider submission has started")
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
    c = db.scalar(
        select(SMSCampaign).where(SMSCampaign.id == campaign_id).with_for_update()
    )
    if not c or c.status not in {"unknown", "submitted", "partially_delivered"}:
        raise HTTPException(409, "Only submitted or unknown campaigns can be reconciled")
    by_recipient = {}
    for item in data.results:
        recipient = normalize_nepali_phone(item.recipient)
        if not recipient:
            raise HTTPException(400, "Reconciliation contains an invalid recipient")
        if recipient in by_recipient:
            raise HTTPException(400, "Reconciliation contains a duplicate recipient")
        by_recipient[recipient] = item

    recipient_rows = _recipient_rows(db, campaign_id)
    campaign_recipients = {row.recipient for row in recipient_rows}
    unknown_recipients = set(by_recipient) - campaign_recipients
    if unknown_recipients:
        raise HTTPException(400, "Reconciliation contains recipients outside this campaign")

    applied = 0
    for message in recipient_rows:
        item = by_recipient.get(message.recipient)
        if not item:
            continue
        message.status = item.status
        message.provider_id = item.provider_id or None
        message.error = item.error
        applied += 1

    final_states = {message.status for message in recipient_rows}
    if final_states and final_states == {"delivery_confirmed"}:
        derived_status = "delivery_confirmed"
    elif final_states and final_states == {"delivery_failed"}:
        derived_status = "delivery_failed"
    else:
        derived_status = "partially_delivered"
    if data.status != derived_status:
        raise HTTPException(
            400,
            f"Campaign status must match recipient outcomes ({derived_status})",
        )

    c.status = derived_status
    c.provider_response = {
        "reconciled_by": user.id,
        "results": [item.model_dump() for item in data.results],
    }
    record(db, user, "sms_reconciled", "sms_campaign", c.id, "unknown", data.status)
    _notify_campaign_change(db, c, user, c.status, "Campaign reconciled",
                            "Campaign for {public_id} status is now " + data.status + ".")
    db.commit()
    return {"status": c.status, "recipients_updated": applied}


class SmsGatewayIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    protocol: str | None = Field(default=None, max_length=5)
    ip: str | None = Field(default=None, max_length=255)
    port: str | None = Field(default=None, max_length=5)
    token: str | None = Field(default=None, max_length=512)


def _validate_gateway_host(value: str, protocol: str | None, port: str | None) -> None:
    if not value:
        return
    if any(character.isspace() for character in value):
        raise HTTPException(400, "Gateway host must not contain whitespace")

    if "://" in value:
        try:
            parsed = urlsplit(value)
            hostname = parsed.hostname
        except ValueError:
            raise HTTPException(400, "Gateway URL is malformed")
        if parsed.scheme not in {"http", "https"} or not hostname:
            raise HTTPException(400, "Gateway URL must use http or https and include a host")
        if parsed.username or parsed.password or parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
            raise HTTPException(400, "Gateway URL must contain only the scheme, host and optional port")
        if protocol and parsed.scheme != protocol:
            raise HTTPException(400, "Gateway URL scheme must match the selected protocol")
        try:
            parsed.port
        except ValueError:
            raise HTTPException(400, "Gateway URL contains an invalid port")
        if parsed.port is not None and port:
            raise HTTPException(400, "Set the port in either the URL or the separate port field, not both")
        return

    if any(character in value for character in "/?#@"):
        raise HTTPException(400, "Gateway host must be a hostname or IP address, not a URL path")
    if value.startswith("[") and value.endswith("]"):
        try:
            ipaddress.IPv6Address(value[1:-1])
        except ValueError:
            raise HTTPException(400, "Gateway IP address is invalid")
        return
    try:
        parsed_ip = ipaddress.ip_address(value)
        if parsed_ip.version == 6 and "%" in value:
            raise HTTPException(400, "Scoped IPv6 gateway addresses are not supported")
        return
    except ValueError:
        pass
    label = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    if not re.fullmatch(rf"(?=^.{{1,253}}$){label}(?:\.{label})*\.?", value):
        raise HTTPException(400, "Gateway host must be a valid hostname or IP address")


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

    protocol = data.protocol.strip().lower() if data.protocol is not None else None
    ip = data.ip.strip() if data.ip is not None else None
    port = data.port.strip() if data.port is not None else None
    token = data.token.strip() if data.token is not None else None

    if protocol is not None and protocol not in {"http", "https"}:
        raise HTTPException(400, "Protocol must be http or https")
    if data.protocol is not None and not protocol:
        raise HTTPException(400, "Protocol must be http or https")
    if port:
        if not port.isdigit() or not 1 <= int(port) <= 65535:
            raise HTTPException(400, "Port must be between 1 and 65535")
    if token and any(ord(character) < 32 or ord(character) == 127 for character in token):
        raise HTTPException(400, "Gateway token contains invalid control characters")
    _validate_gateway_host(ip or "", protocol, port or "")
    if not any(value is not None for value in (data.protocol, data.ip, data.port, data.token)):
        raise HTTPException(400, "Provide at least one gateway setting to update")

    if protocol is not None:
        _gateway_setting(db, "sms_gateway_protocol", protocol, user.id)
    if ip is not None:
        _gateway_setting(db, "sms_gateway_ip", ip, user.id)
    if port is not None:
        _gateway_setting(db, "sms_gateway_port", port, user.id)
    if token:
        _gateway_setting(db, "sms_gateway_token", token, user.id)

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

