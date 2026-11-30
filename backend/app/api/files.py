import hashlib
import hmac
import time
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.audit import record
from app.config import settings
from app.db import get_db
from app.events import publish
from app.models import Attachment, DownloadLog, ServiceRequest, User
from app.security import current_user, require_roles
from app.utils import get_or_create_profile, notify, private_filename, validate_filename

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager", "staff")


def _storage_dir() -> Path:
    path = Path(settings.upload_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _client_request(db, request_id, user_id):
    req = db.get(ServiceRequest, request_id)
    if not req or req.client_id != user_id:
        raise HTTPException(404, "Request not found")
    return req


def _staff_request(db, request_id, user):
    req = db.get(ServiceRequest, request_id)
    if not req:
        raise HTTPException(404, "Request not found")
    if user.role == "staff" and req.assigned_to != user.id:
        raise HTTPException(403, "Not assigned to this request")
    return req


def _out(a):
    return {"id": a.id, "request_id": a.request_id, "kind": a.kind,
            "original_name": a.original_name, "content_type": a.content_type,
            "size": a.size, "version": a.version, "is_final": a.is_final,
            "approved_by": a.approved_by, "approved_at": a.approved_at,
            "uploader_id": a.uploader_id, "created_at": a.created_at}


def _token(attachment_id: int, user_id: int, expires: int) -> str:
    message = f"{attachment_id}:{user_id}:{expires}".encode()
    return hmac.new(settings.secret_key.encode(), message, hashlib.sha256).hexdigest()


async def _prepare(upload: UploadFile) -> tuple[str, bytes]:
    """Validate and read a file before anything is written to storage."""
    try:
        safe_name = validate_filename(upload.filename)
    except ValueError as exc:
        raise HTTPException(400, f"{upload.filename or 'file'}: {exc}")
    content = await upload.read(settings.max_upload_bytes + 1)
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(413, f"{safe_name}: File exceeds the configured size limit")
    if not content:
        raise HTTPException(400, f"{safe_name}: Empty file")
    return safe_name, content


def _store(db, safe_name: str, content: bytes, upload: UploadFile,
           request_id: int, user: User, kind: str):
    stored = private_filename(safe_name)
    (_storage_dir() / stored).write_bytes(content)
    last = db.scalar(select(Attachment).where(Attachment.request_id == request_id,
                                               Attachment.kind == kind)
                     .order_by(Attachment.version.desc()))
    a = Attachment(request_id=request_id, uploader_id=user.id, kind=kind,
                   original_name=safe_name, storage_name=stored,
                   content_type=upload.content_type or "application/octet-stream",
                   size=len(content), version=(last.version + 1) if last else 1)
    db.add(a)
    db.flush()
    return a


async def _save(db, upload: UploadFile, request_id: int, user: User, kind: str):
    safe_name, content = await _prepare(upload)
    return _store(db, safe_name, content, upload, request_id, user, kind)


@router.post("/client/files", status_code=201)
async def client_upload(request_id: int, upload: UploadFile = File(...),
                        db: Session = Depends(get_db), user: User = Depends(current_user)):
    req = _client_request(db, request_id, user.id)
    a = await _save(db, upload, req.id, user, "source")
    for who in db.scalars(select(User).where(User.role.in_(["admin", "super_admin", "manager"]))).all():
        notify(db, who.id, "New source files", f"{a.original_name} uploaded for {req.public_id}",
               kind="file", request_id=req.id)
    record(db, user, "source_uploaded", "attachment", a.id)
    db.commit()
    db.refresh(a)
    return _out(a)


@router.post("/admin/files", status_code=201)
async def staff_upload(request_id: int, kind: str = Query(pattern="^(draft|deliverable)$"),
                       upload: UploadFile = File(...), db: Session = Depends(get_db),
                       user: User = Depends(require_roles(*MANAGE))):
    req = _staff_request(db, request_id, user)
    a = await _save(db, upload, req.id, user, kind)
    if kind == "deliverable":
        notify(db, req.client_id, "New file ready to download",
               f"{a.original_name} was added to {req.public_id}. Open the project to download it.",
               kind="deliverable", request_id=req.id)
    else:
        notify(db, req.client_id, "New file shared",
               f"{a.original_name} was added to {req.public_id}",
               kind="file", request_id=req.id)
    publish(db, req, "file.ready", user, audiences=("client", "admin"),
            extra={"filename": a.original_name, "file_kind": kind})
    record(db, user, "file_uploaded", "attachment", a.id, "", kind)
    db.commit()
    db.refresh(a)
    return _out(a)


@router.get("/client/files")
def client_files(request_id: int | None = None, db: Session = Depends(get_db),
                 user: User = Depends(current_user)):
    query = select(Attachment).join(ServiceRequest, Attachment.request_id == ServiceRequest.id)
    query = query.where(ServiceRequest.client_id == user.id)
    if request_id:
        query = query.where(Attachment.request_id == request_id)
    rows = db.scalars(query.order_by(Attachment.created_at.desc()).limit(500)).all()
    return [_out(a) for a in rows]


@router.get("/admin/files")
def admin_files(request_id: int | None = None, db: Session = Depends(get_db),
                user: User = Depends(require_roles(*MANAGE))):
    query = select(Attachment)
    if request_id:
        query = query.where(Attachment.request_id == request_id)
    if user.role == "staff":
        allowed = select(ServiceRequest.id).where(ServiceRequest.assigned_to == user.id)
        query = query.where(Attachment.request_id.in_(allowed))
    rows = db.scalars(query.order_by(Attachment.created_at.desc()).limit(500)).all()
    return [_out(a) for a in rows]


def _readable_attachment(db, attachment_id: int, user: User):
    a = db.get(Attachment, attachment_id)
    if not a:
        raise HTTPException(404, "File not found")
    req = db.get(ServiceRequest, a.request_id)
    if user.role == "client" and req.client_id != user.id:
        raise HTTPException(404, "File not found")
    if user.role == "staff" and req.assigned_to != user.id:
        raise HTTPException(404, "File not found")
    return a


@router.get("/files/{attachment_id}/url")
def signed_url(attachment_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    a = _readable_attachment(db, attachment_id, user)
    expires = int(time.time()) + 600
    sig = _token(a.id, user.id, expires)
    return {"url": f"/api/v1/files/{a.id}/download?expires={expires}&token={sig}",
            "expires_in": 600, "filename": a.original_name}


@router.get("/files/{attachment_id}/preview")
def preview_url(attachment_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Signed, user-bound URL for viewing a private attachment inline."""
    a = _readable_attachment(db, attachment_id, user)
    expires = int(time.time()) + 600
    sig = _token(a.id, user.id, expires)
    return {"url": f"/api/v1/files/{a.id}/download?expires={expires}&token={sig}&inline=1",
            "expires_in": 600, "filename": a.original_name, "content_type": a.content_type}


@router.get("/files/{attachment_id}/download")
def download(attachment_id: int, expires: int, token: str, inline: bool = False,
             db: Session = Depends(get_db), user: User = Depends(current_user)):
    if expires < int(time.time()):
        raise HTTPException(410, "Download link expired")
    expected = _token(attachment_id, user.id, expires)
    if not hmac.compare_digest(expected, token):
        raise HTTPException(403, "Invalid download link")
    a = _readable_attachment(db, attachment_id, user)
    path = _storage_dir() / a.storage_name
    if not path.is_file():
        raise HTTPException(404, "Stored file is missing")
    db.add(DownloadLog(attachment_id=a.id, user_id=user.id))
    record(db, user, "file_downloaded", "attachment", a.id)
    db.commit()
    return FileResponse(path, filename=a.original_name, media_type=a.content_type,
                        content_disposition_type="inline" if inline else "attachment")


@router.post("/admin/files/{attachment_id}/approve")
def approve_file(attachment_id: int, db: Session = Depends(get_db),
                 user: User = Depends(require_roles("admin", "super_admin", "manager"))):
    from datetime import datetime, timezone
    a = db.get(Attachment, attachment_id)
    if not a or a.kind != "deliverable":
        raise HTTPException(404, "Deliverable not found")
    a.is_final = True
    a.approved_by = user.id
    a.approved_at = datetime.now(timezone.utc)
    req = db.get(ServiceRequest, a.request_id)
    req.status = "client_review"
    record(db, user, "deliverable_approved", "attachment", a.id)
    notify(db, req.client_id, "Deliverable ready to download",
           f"{a.original_name} is ready. Open the project to download it.",
           kind="deliverable", request_id=req.id)
    publish(db, req, "file.ready", user, audiences=("client", "admin"),
            extra={"filename": a.original_name, "file_kind": "deliverable"})
    db.commit()
    return _out(a)


@router.get("/client/deliverables")
def client_deliverables(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(select(Attachment).join(ServiceRequest, Attachment.request_id == ServiceRequest.id)
                      .where(ServiceRequest.client_id == user.id, Attachment.is_final.is_(True))
                      .order_by(Attachment.created_at.desc())).all()
    return [_out(a) for a in rows]
