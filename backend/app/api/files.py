import hashlib
import hmac
import mimetypes
import os
import tempfile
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
from app.catalog import canonical_status
from app.workflow_states import TERMINAL_STAGES
from app.security import current_user, require_roles
from app.utils import get_or_create_profile, notify, private_filename, validate_filename

router = APIRouter(prefix="/api/v1")
MANAGE = ("admin", "super_admin", "manager", "staff")


def _storage_dir() -> Path:
    path = Path(settings.upload_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _client_request(db, request_id, user_id):
    # Serialize uploads for the same request so attachment version numbers are unique.
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == request_id).with_for_update()
    )
    if not req or req.client_id != user_id:
        raise HTTPException(404, "Request not found")
    return req


def _staff_request(db, request_id, user):
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == request_id).with_for_update()
    )
    if not req:
        raise HTTPException(404, "Request not found")
    if user.role == "staff" and req.assigned_to != user.id:
        raise HTTPException(403, "Not assigned to this request")
    return req


def _out(a):
    return {"id": a.id, "request_id": a.request_id, "kind": a.kind,
            "original_name": a.original_name, "content_type": _safe_content_type(a.original_name),
            "size": a.size, "version": a.version, "is_final": a.is_final,
            "approved_by": a.approved_by, "approved_at": a.approved_at,
            "uploader_id": a.uploader_id, "created_at": a.created_at}


def _token(attachment_id: int, user_id: int, expires: int) -> str:
    message = f"{attachment_id}:{user_id}:{expires}".encode()
    return hmac.new(settings.secret_key.encode(), message, hashlib.sha256).hexdigest()


def _safe_content_type(original_name: str) -> str:
    """Derive a response type from the allow-listed extension, not DB/user input."""
    return mimetypes.guess_type(original_name)[0] or "application/octet-stream"


def _attachment_path(attachment: Attachment) -> Path:
    """Resolve a stored file strictly inside the private upload directory."""
    name = Path(attachment.storage_name or "")
    root = _storage_dir().resolve()
    if not name.name or name.name != attachment.storage_name or name.is_absolute():
        raise HTTPException(404, "File not found")
    candidate = root / name.name
    if candidate.is_symlink():
        raise HTTPException(404, "File not found")
    resolved = candidate.resolve()
    if resolved.parent != root:
        raise HTTPException(404, "File not found")
    return resolved


async def _prepare(upload: UploadFile) -> tuple[str, Path, int]:
    """Validate and stream an upload to private disk without buffering it all in RAM."""
    try:
        safe_name = validate_filename(upload.filename)
    except ValueError as exc:
        raise HTTPException(400, f"{upload.filename or 'file'}: {exc}")

    storage_dir = _storage_dir()
    fd, temporary_name = tempfile.mkstemp(prefix=".upload-", dir=storage_dir)
    temporary_path = Path(temporary_name)
    size = 0
    try:
        with os.fdopen(fd, "wb") as destination:
            while chunk := await upload.read(1024 * 1024):
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise HTTPException(413, f"{safe_name}: File exceeds the configured size limit")
                destination.write(chunk)
        if size == 0:
            raise HTTPException(400, f"{safe_name}: Empty file")
        return safe_name, temporary_path, size
    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise


def _store(db, safe_name: str, temporary_path: Path, size: int,
           request_id: int, user: User, kind: str):
    stored = private_filename(safe_name)
    last = db.scalar(select(Attachment).where(Attachment.request_id == request_id,
                                               Attachment.kind == kind)
                     .order_by(Attachment.version.desc()))
    # Never trust the browser-supplied Content-Type. It is user-controlled and
    # could make active content render on the portal's origin.
    detected_type = _safe_content_type(safe_name)
    a = Attachment(request_id=request_id, uploader_id=user.id, kind=kind,
                   original_name=safe_name, storage_name=stored,
                   content_type=detected_type,
                   size=size, version=(last.version + 1) if last else 1)
    db.add(a)
    db.flush()
    os.replace(temporary_path, _storage_dir() / stored)
    return a


async def _save(db, upload: UploadFile, request_id: int, user: User, kind: str):
    safe_name, temporary_path, size = await _prepare(upload)
    try:
        return _store(db, safe_name, temporary_path, size, request_id, user, kind)
    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise


def _commit_upload(db: Session, attachment: Attachment) -> None:
    try:
        db.commit()
    except Exception:
        db.rollback()
        (_storage_dir() / attachment.storage_name).unlink(missing_ok=True)
        raise


def _rollback_upload(db: Session, attachment: Attachment) -> None:
    db.rollback()
    (_storage_dir() / attachment.storage_name).unlink(missing_ok=True)


@router.post("/client/files", status_code=201)
async def client_upload(request_id: int, upload: UploadFile = File(...),
                        db: Session = Depends(get_db), user: User = Depends(current_user)):
    req = _client_request(db, request_id, user.id)
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot receive new source files")
    a = await _save(db, upload, req.id, user, "source")
    try:
        for who in db.scalars(select(User).where(User.role.in_(["admin", "super_admin", "manager"]))).all():
            notify(db, who.id, "New source files", f"{a.original_name} uploaded for {req.public_id}",
                   kind="file", request_id=req.id)
        record(db, user, "source_uploaded", "attachment", a.id)
        _commit_upload(db, a)
    except Exception:
        _rollback_upload(db, a)
        raise
    db.refresh(a)
    return _out(a)


@router.post("/admin/files", status_code=201)
async def staff_upload(request_id: int, kind: str = Query(pattern="^(draft|deliverable)$"),
                       upload: UploadFile = File(...), db: Session = Depends(get_db),
                       user: User = Depends(require_roles(*MANAGE))):
    req = _staff_request(db, request_id, user)
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot receive new files")
    a = await _save(db, upload, req.id, user, kind)
    try:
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
        _commit_upload(db, a)
    except Exception:
        _rollback_upload(db, a)
        raise
    db.refresh(a)
    return _out(a)


@router.get("/client/files")
def client_files(request_id: int | None = None, db: Session = Depends(get_db),
                 user: User = Depends(current_user)):
    query = select(Attachment).join(ServiceRequest, Attachment.request_id == ServiceRequest.id)
    query = query.where(ServiceRequest.client_id == user.id)
    if request_id is not None:
        query = query.where(Attachment.request_id == request_id)
    query = query.where(
        (Attachment.kind == "source")
        | ((Attachment.kind == "deliverable") & Attachment.is_final.is_(True))
    )
    rows = db.scalars(query.order_by(Attachment.created_at.desc()).limit(500)).all()
    return [_out(a) for a in rows]


@router.get("/admin/files")
def admin_files(request_id: int | None = None, db: Session = Depends(get_db),
                user: User = Depends(require_roles(*MANAGE))):
    query = select(Attachment)
    if request_id is not None:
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
    if not req:
        raise HTTPException(404, "File not found")
    if user.role == "client":
        if req.client_id != user.id:
            raise HTTPException(404, "File not found")
        if a.kind != "source" and not (a.kind == "deliverable" and a.is_final):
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
            "expires_in": 600, "filename": a.original_name,
            "content_type": _safe_content_type(a.original_name)}


@router.get("/files/{attachment_id}/download")
def download(attachment_id: int, expires: int, token: str, inline: bool = False,
             db: Session = Depends(get_db), user: User = Depends(current_user)):
    if expires < int(time.time()):
        raise HTTPException(410, "Download link expired")
    expected = _token(attachment_id, user.id, expires)
    if not hmac.compare_digest(expected, token):
        raise HTTPException(403, "Invalid download link")
    a = _readable_attachment(db, attachment_id, user)
    path = _attachment_path(a)
    if not path.is_file():
        raise HTTPException(404, "Stored file is missing")
    db.add(DownloadLog(attachment_id=a.id, user_id=user.id))
    record(db, user, "file_downloaded", "attachment", a.id)
    db.commit()
    # Only raster images and PDFs are eligible for inline display. All other
    # formats are forced to download, regardless of the requested inline flag.
    response_type = _safe_content_type(a.original_name)
    inline_types = {"image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"}
    safe_inline = inline and response_type in inline_types
    return FileResponse(
        path,
        filename=a.original_name,
        media_type=response_type,
        content_disposition_type="inline" if safe_inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox"},
    )


@router.post("/admin/files/{attachment_id}/approve")
def approve_file(attachment_id: int, db: Session = Depends(get_db),
                 user: User = Depends(require_roles("admin", "super_admin", "manager"))):
    from datetime import datetime, timezone
    # Lock the request first, matching the upload path's lock order. This
    # serializes approval against a concurrent newer-version upload on PostgreSQL.
    attachment_ref = db.get(Attachment, attachment_id)
    if not attachment_ref or attachment_ref.kind != "deliverable":
        raise HTTPException(404, "Deliverable not found")
    req = db.scalar(
        select(ServiceRequest).where(ServiceRequest.id == attachment_ref.request_id).with_for_update()
    )
    a = db.scalar(
        select(Attachment).where(Attachment.id == attachment_id).with_for_update()
    )
    if not a or a.kind != "deliverable" or not req:
        raise HTTPException(404, "Deliverable not found")
    if canonical_status(req.status) in TERMINAL_STAGES:
        raise HTTPException(409, "A request in a final stage cannot receive approval")
    if a.is_final:
        raise HTTPException(409, "This deliverable has already been approved")
    newer_version = db.scalar(
        select(Attachment.id).where(
            Attachment.request_id == a.request_id,
            Attachment.kind == "deliverable",
            Attachment.version > a.version,
        ).limit(1)
    )
    if newer_version is not None:
        raise HTTPException(409, "A newer deliverable version must be approved instead")
    a.is_final = True
    a.approved_by = user.id
    a.approved_at = datetime.now(timezone.utc)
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
                      .where(
                          ServiceRequest.client_id == user.id,
                          Attachment.kind == "deliverable",
                          Attachment.is_final.is_(True),
                      )
                      .order_by(Attachment.created_at.desc()).limit(500)).all()
    return [_out(a) for a in rows]
