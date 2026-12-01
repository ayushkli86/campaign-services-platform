import os
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from app.db import Base, engine, get_db, SessionLocal
from app.models import User, ServiceRequest, SMSCampaign, Message, ProjectMessage, AuditLog
from app.utils import normalize_nepali_phone, notify
from app.schemas import RegisterIn, LoginIn, RequestIn, StatusIn, AssignIn, PlanIn, QuoteIn, SMSRequestIn, MessageIn
from app.security import hash_password, verify_password, create_token, current_user, require_roles
from app.aakashsms import AakashSMS
from app.config import settings
from app.catalog import QUEUE_KEYS, REQUEST_STATUSES, SERVICE_QUEUES, canonical_status, queue_key_for
from app.request_engine import classify, new_request_id, queue_keys, queue_label, route_key_for
from app.sms_estimate import estimate_sms, snapshot
from app.workflow_states import validate_change
from app.bootstrap import ensure_defaults
from app.api import admin, auth_ext, content, finance, files, imports, messaging, sms_ext, workflows
from app.events import event_type_for_status, publish
from app.events import router as events_router
from app.middleware import RateLimitMiddleware, SecurityHeadersMiddleware
from app.workflow import route_request

# Development convenience only. Production deployments set
# AUTO_CREATE_TABLES=0 and apply `alembic upgrade head` instead.
if settings.auto_create_tables:
    Base.metadata.create_all(bind=engine)
with SessionLocal() as _bootstrap_db:
    ensure_defaults(_bootstrap_db)

app = FastAPI(title="Campaign Services Platform API", version="0.1.0")
app.state.trust_proxy_headers = settings.trust_proxy_headers
# Order matters: Starlette's last-added middleware is outermost. CORS must wrap
# the limiter so 429s are readable by the browser, and the security headers
# must wrap it too so rejected responses still carry them.
app.add_middleware(RateLimitMiddleware, enabled=settings.rate_limit_enabled)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def audit(db, actor, action, entity_type, entity_id, old="", new="", result="success"):
    db.add(AuditLog(actor_id=actor.id, action=action, entity_type=entity_type,
                    entity_id=entity_id, previous_value=str(old), new_value=str(new), result=result))

@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/v1/catalog")
def catalog():
    """Shared status/queue vocabulary for the public, client and admin areas."""
    return {"statuses": list(REQUEST_STATUSES), "queues": list(SERVICE_QUEUES)}

@app.post("/api/v1/auth/register")
def register(data: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == data.email.lower())):
        raise HTTPException(409, "Email already registered")
    user = User(name=data.name, email=data.email.lower(), password_hash=hash_password(data.password), role="client")
    db.add(user); db.commit(); db.refresh(user)
    return {"id": user.id, "email": user.email, "role": user.role}

@app.post("/api/v1/auth/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not verify_password(data.password, user.password_hash) or not user.is_active:
        raise HTTPException(401, "Incorrect email or password")
    return {"access_token": create_token(user), "token_type": "bearer",
            "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}

@app.get("/api/v1/auth/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role}

@app.post("/api/v1/client/requests")
def create_request(data: RequestIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if data.service_type == "bulk_sms":
        raise HTTPException(400, "Use the dedicated SMS campaign request endpoint for bulk SMS")
    # Service types come from the central catalog. Adding a service is a data
    # change, not a code change; inactive categories cannot accept requests.
    classify(db, data.service_type)
    req = ServiceRequest(public_id=new_request_id(db, data.service_type),
        client_id=user.id, service_type=data.service_type, title=data.title,
        description=data.description, request_data=data.request_data,
        requested_deadline=data.requested_deadline)
    db.add(req); db.flush()
    route_request(db, req, user)
    publish(db, req, "request.created", user, audiences=("admin",))
    db.commit(); db.refresh(req)
    return {"id": req.id, "public_id": req.public_id, "status": req.status}

@app.post("/api/v1/client/sms-requests")
def create_sms_request(data: SMSRequestIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    # This only creates a request. It never sends SMS.
    classify(db, "bulk_sms")
    estimate = estimate_sms(db, data.message_text, data.recipients)
    saved_estimate = snapshot(estimate)
    req = ServiceRequest(public_id=new_request_id(db, "bulk_sms"),
        client_id=user.id, service_type="bulk_sms", title=data.title,
        description=data.description, requested_deadline=data.requested_deadline,
        request_data={"message_text": data.message_text, "recipient_count": len(data.recipients),
                      "sms_estimate": saved_estimate, "requested_send_at": data.requested_send_at})
    db.add(req); db.flush()
    # Normalize once at submission so recipients, per-recipient tracking and
    # later reconciliation all use the same canonical numbers.
    normalized, flagged = [], []
    for raw in data.recipients:
        number = normalize_nepali_phone(str(raw))
        if not number:
            flagged.append((str(raw), "invalid"))
        elif number in normalized:
            flagged.append((number, "duplicate"))
        else:
            normalized.append(number)
    campaign = SMSCampaign(request_id=req.id, message_text=data.message_text,
                           recipients=normalized, status="awaiting_review",
                           accepted_count=len(normalized), invalid_count=len(flagged))
    db.add(campaign); db.flush()
    for number in normalized:
        db.add(Message(campaign_id=campaign.id, recipient=number, status="queued"))
    for number, status in flagged:
        db.add(Message(campaign_id=campaign.id, recipient=number, status=status))
    route_request(db, req, user)
    publish(db, req, "request.created", user, audiences=("admin",))
    db.commit(); db.refresh(req)
    return {"request_id": req.id, "public_id": req.public_id, "status": "awaiting_review",
            "estimate": saved_estimate, "requested_send_at": data.requested_send_at,
            "message": "Request submitted for administrator review. No SMS has been sent."}

@app.get("/api/v1/client/requests")
def my_requests(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(select(ServiceRequest).where(ServiceRequest.client_id == user.id).order_by(ServiceRequest.created_at.desc())).all()
    return [{"id":r.id,"public_id":r.public_id,"service_type":r.service_type,"title":r.title,
             "status":canonical_status(r.status),"created_at":r.created_at} for r in rows]

@app.get("/api/v1/admin/queues/{queue_ref}")
def admin_queue(queue_ref: str, q: str | None = None, db: Session = Depends(get_db),
                user: User = Depends(require_roles("admin","manager","staff"))):
    """One canonical queue view; legacy service paths resolve to their queue."""
    keys = queue_keys(db)
    target = queue_ref if queue_ref in QUEUE_KEYS else route_key_for(db, queue_ref)
    query = select(ServiceRequest).order_by(ServiceRequest.created_at.asc())
    if user.role == "staff":
        query = query.where(ServiceRequest.assigned_to == user.id)
    rows = [row for row in db.scalars(query).all()
            if keys.get(row.service_type, queue_key_for(row.service_type)) == target]
    names = {person.id: person.name for person in db.scalars(select(User)).all()}
    output = [{"id": r.id, "public_id": r.public_id, "client_id": r.client_id,
               "client": names.get(r.client_id), "service_type": r.service_type,
               "queue_key": target, "queue": queue_label(target), "title": r.title,
               "description": r.description, "status": canonical_status(r.status), "priority": r.priority,
               "assigned_to": r.assigned_to, "created_at": r.created_at} for r in rows]
    if q:
        needle = q.strip().lower()
        output = [row for row in output if any(needle in str(value or "").lower() for value in (
            row["public_id"], row["title"], row["description"], row["client"], row["service_type"]))]
    return output

@app.post("/api/v1/admin/requests/{request_id}/status")
def update_status(request_id: int, data: StatusIn, db: Session = Depends(get_db), user: User = Depends(require_roles("admin","manager","staff"))):
    req = db.get(ServiceRequest, request_id)
    if not req: raise HTTPException(404, "Request not found")
    if user.role == "staff" and req.assigned_to != user.id: raise HTTPException(403, "Not assigned to this request")
    target = validate_change(req.status, data.status, user.role)
    old = req.status; req.status = target
    if data.note and user.role in {"admin","manager"}: req.internal_notes += "\n" + data.note
    audit(db,user,"status_changed","service_request",req.id,old,target)
    # The note is internal: clients get the shared status change only.
    previous_label = canonical_status(old).replace("_", " ").title()
    next_label = canonical_status(target).replace("_", " ").title()
    notify(db, req.client_id, f"Status updated: {next_label}",
           f"{req.public_id} moved from {previous_label} to {next_label}.",
           kind="status", request_id=req.id)
    if canonical_status(target) == "finished":
        notify(db, req.client_id, "Work completed",
               f"{req.public_id} is complete. Open the project and click Download to get your final files.",
               kind="completed", request_id=req.id)
    publish(db, req, event_type_for_status(target), user,
            audiences=("client", "admin"), status=target)
    db.commit()
    return {"id":req.id,"status":target}

@app.post("/api/v1/admin/requests/{request_id}/assign")
def assign(request_id: int, data: AssignIn, db: Session = Depends(get_db), user: User = Depends(require_roles("admin","manager"))):
    req = db.get(ServiceRequest, request_id)
    staff = db.get(User, data.staff_id)
    if not req or not staff: raise HTTPException(404, "Request or staff user not found")
    if staff.role not in {"staff","manager","admin"}: raise HTTPException(400, "Assignee must be staff or admin")
    old=req.assigned_to; req.assigned_to=staff.id
    audit(db,user,"assigned","service_request",req.id,old,staff.id)
    publish(db, req, "request.assigned", user, audiences=("admin",))
    db.commit()
    return {"assigned_to":staff.id}

@app.post("/api/v1/admin/requests/{request_id}/plan")
def plan_request(request_id: int, data: PlanIn, db: Session = Depends(get_db), user: User = Depends(require_roles("admin","manager"))):
    """Explicit planning controls; nothing here starts, sends or completes work."""
    req = db.get(ServiceRequest, request_id)
    if not req: raise HTTPException(404, "Request not found")
    if data.priority is not None:
        if data.priority not in {"low","normal","high","urgent"}:
            raise HTTPException(400, "Invalid priority")
        req.priority = data.priority
    if data.deadline is not None:
        req.requested_deadline = data.deadline[:40] or None
    record_plan = f"priority={req.priority}; deadline={req.requested_deadline or '-'}"
    audit(db,user,"plan_updated","service_request",req.id,"",record_plan)
    notify(db, req.client_id, "Request plan updated",
           f"{req.public_id}: priority {req.priority}, deadline {req.requested_deadline or 'not set'}.",
           kind="plan", request_id=req.id)
    publish(db, req, "request.plan_updated", user, audiences=("client", "admin"))
    db.commit()
    return {"priority":req.priority,"deadline":req.requested_deadline}

@app.post("/api/v1/admin/requests/{request_id}/quote")
def quote(request_id: int, data: QuoteIn, db: Session = Depends(get_db), user: User = Depends(require_roles("admin","manager"))):
    req=db.get(ServiceRequest,request_id)
    if not req: raise HTTPException(404,"Request not found")
    req.quote_amount=data.amount; req.quote_currency=data.currency; req.status="client_review"
    audit(db,user,"quote_created","service_request",req.id,"",f"{data.currency} {data.amount}")
    publish(db, req, "request.status_updated", user,
            audiences=("client", "admin"), status=req.status)
    db.commit()
    return {"quote_amount":req.quote_amount,"currency":req.quote_currency}

@app.post("/api/v1/client/requests/{request_id}/accept-quote")
def accept_quote(request_id:int, db:Session=Depends(get_db), user:User=Depends(current_user)):
    req=db.get(ServiceRequest,request_id)
    if not req or req.client_id != user.id: raise HTTPException(404,"Request not found")
    if canonical_status(req.status) != "client_review": raise HTTPException(409,"No quote awaiting approval")
    req.client_approved_quote=True; req.status="working"
    publish(db, req, "request.status_updated", user, audiences=("admin",), status=req.status)
    db.commit()
    return {"status":"working"}

@app.get("/api/v1/admin/sms-queue")
def sms_queue(db:Session=Depends(get_db), user:User=Depends(require_roles("admin","manager"))):
    active_statuses = ["awaiting_review", "validation_failed", "awaiting_quote",
                       "awaiting_client_approval", "awaiting_payment", "approved",
                       "ready_to_send", "submitting", "submitted", "paused",
                       "partially_delivered", "delivery_failed", "unknown"]
    rows=db.scalars(select(SMSCampaign).where(SMSCampaign.status.in_(active_statuses))).all()
    return [{"id":c.id,"request_id":c.request_id,"public_id":c.request.public_id if c.request else None,
             "message_text":c.message_text,"recipient_count":len(c.recipients),"status":c.status,
             "accepted_count":c.accepted_count,"invalid_count":c.invalid_count,
             "estimate":(c.request.request_data or {}).get("sms_estimate") if c.request else None,
             "requested_send_at":(c.request.request_data or {}).get("requested_send_at") if c.request else None}
            for c in rows]

@app.post("/api/v1/admin/sms-campaigns/{campaign_id}/approve")
def approve_sms(campaign_id:int, db:Session=Depends(get_db), user:User=Depends(require_roles("admin"))):
    c=db.get(SMSCampaign,campaign_id)
    if not c: raise HTTPException(404,"Campaign not found")
    if c.status != "awaiting_review": raise HTTPException(409,"Campaign is not awaiting review")
    c.status="approved"
    audit(db,user,"sms_campaign_approved","sms_campaign",c.id,"awaiting_review","approved")
    req = db.get(ServiceRequest, c.request_id)
    if req:
        notify(db, req.client_id, "Campaign approved",
               f"Campaign for {req.public_id} was approved. Sending has not started.",
               kind="sms", request_id=req.id)
        publish(db, req, "campaign.status_updated", user,
                audiences=("client", "admin"), status=c.status, raw_status=True)
    db.commit()
    return {"status":"approved","message":"Approved only. Sending has not started."}

@app.post("/api/v1/admin/sms-campaigns/{campaign_id}/execute")
async def execute_sms(campaign_id:int, db:Session=Depends(get_db), user:User=Depends(require_roles("admin"))):
    c=db.get(SMSCampaign,campaign_id)
    if not c: raise HTTPException(404,"Campaign not found")
    if c.status != "approved": raise HTTPException(409,"Campaign must be approved before execution")
    if not c.recipients: raise HTTPException(400,"No recipients")
    # Mark uncertain before network I/O; never blindly retry an ambiguous outcome.
    c.status="submitting"
    from datetime import datetime, timezone
    c.execution_started_at=datetime.now(timezone.utc)
    req = db.get(ServiceRequest, c.request_id)
    if req:
        publish(db, req, "campaign.status_updated", user,
                audiences=("client", "admin"), status=c.status, raw_status=True)
    db.commit()
    try:
        try:
            provider = AakashSMS.from_db(db)
        except AttributeError:
            provider = AakashSMS()
        result = await provider.send(c.recipients, c.message_text)
        c.provider_response=result
        c.status="submitted"  # Provider acceptance is not delivery confirmation.
        for recipient in db.scalars(select(Message).where(Message.campaign_id == c.id)).all():
            if recipient.status == "queued":
                recipient.status = "submitted"
        audit(db,user,"sms_submitted","sms_campaign",c.id,"approved","submitted")
        if req:
            notify(db, req.client_id, "Campaign submitted",
                   f"Campaign for {req.public_id} was sent to the provider. Delivery is not yet confirmed.",
                   kind="sms", request_id=req.id)
            publish(db, req, "campaign.status_updated", user,
                    audiences=("client", "admin"), status=c.status, raw_status=True)
        db.commit()
        return {"status":"submitted","provider_response":result,"note":"Submission accepted/returned by provider; delivery is not confirmed."}
    except Exception as exc:
        c.status="unknown"
        for recipient in db.scalars(select(Message).where(Message.campaign_id == c.id)).all():
            if recipient.status in {"queued", "submitting"}:
                recipient.status = "unknown"
        c.provider_response={"error_type":type(exc).__name__,"message":"Submission outcome may be unknown; manual provider reconciliation required."}
        audit(db,user,"sms_submission_unknown","sms_campaign",c.id,"submitting","unknown","unknown")
        if req:
            notify(db, req.client_id, "Campaign status uncertain",
                   f"Campaign for {req.public_id} needs provider reconciliation before delivery is known.",
                   kind="sms", request_id=req.id)
            publish(db, req, "campaign.status_updated", user,
                    audiences=("client", "admin"), status=c.status, raw_status=True)
        db.commit()
        raise HTTPException(502,"SMS submission outcome is unknown. Do not retry until reconciled with provider.")

@app.get("/api/v1/admin/audit-logs")
def audit_logs(db:Session=Depends(get_db), user:User=Depends(require_roles("admin"))):
    rows=db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(500)).all()
    return [{"id":x.id,"actor_id":x.actor_id,"action":x.action,"entity_type":x.entity_type,
             "entity_id":x.entity_id,"previous_value":x.previous_value,"new_value":x.new_value,
             "result":x.result,"created_at":x.created_at} for x in rows]

@app.get("/api/v1/admin/aakashsms/credits")
async def credits(db: Session = Depends(get_db), user:User=Depends(require_roles("admin"))):
    try:
        provider = AakashSMS.from_db(db)
    except AttributeError:
        provider = AakashSMS()
    if not provider.token:
        return {"enabled": False, "status": "disabled",
                "message": "AakashSMS token is not configured; live sending and credit checks are disabled"}
    try:
        await provider.credits()
    except Exception:
        raise HTTPException(502,"Could not retrieve provider credits; check server configuration and provider status")
    return {"enabled": True, "status": "connected"}

# Feature routers. Registered last so the safety-critical routes above remain
# the canonical handlers for client submission and SMS execution.
for _router in (auth_ext.router, content.router, finance.router, messaging.router,
                files.router, sms_ext.router, imports.router, workflows.router,
                admin.router, events_router):
    app.include_router(_router)
