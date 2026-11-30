import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import record
from app.config import settings
from app.db import get_db
from app.models import AuthToken, ContactMessage, User, UserProfile
from app.schemas import ContactIn, ProfileIn
from app.security import current_user, hash_password, verify_password
from app.utils import get_or_create_profile, notify

router = APIRouter(prefix="/api/v1")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _not_expired(row) -> bool:
    """SQLite returns naive datetimes; compare like with like."""
    if row.used_at is not None:
        return False
    expires_at = row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return expires_at >= datetime.now(timezone.utc)


def _issue_token(db, user_id: int, purpose: str, hours: int = 24) -> str:
    token = secrets.token_urlsafe(32)
    db.add(AuthToken(user_id=user_id, token_hash=_token_hash(token), purpose=purpose,
                     expires_at=datetime.now(timezone.utc) + timedelta(hours=hours)))
    db.flush()
    return token


@router.get("/client/profile")
def get_profile(db: Session = Depends(get_db), user: User = Depends(current_user)):
    p = get_or_create_profile(db, user)
    db.commit()
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role,
            "phone": p.phone, "address": p.address, "organization": p.organization,
            "email_verified": p.email_verified, "created_at": user.created_at}


@router.patch("/client/profile")
def update_profile(data: ProfileIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    p = get_or_create_profile(db, user)
    user.name = data.name
    p.phone, p.address, p.organization = data.phone, data.address, data.organization
    record(db, user, "profile_updated", "user", user.id)
    db.commit()
    return {"name": user.name, "phone": p.phone, "address": p.address,
            "organization": p.organization}


@router.post("/auth/verify-email", status_code=200)
def verify_email(token: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = db.scalar(select(AuthToken).where(AuthToken.token_hash == _token_hash(token),
                                            AuthToken.purpose == "verify"))
    if not row or row.user_id != user.id or not _not_expired(row):
        raise HTTPException(400, "Invalid or expired verification token")
    p = get_or_create_profile(db, user)
    p.email_verified = True
    row.used_at = datetime.now(timezone.utc)
    db.commit()
    return {"email_verified": True}


@router.post("/auth/request-email-verification")
def request_verification(db: Session = Depends(get_db), user: User = Depends(current_user)):
    token = _issue_token(db, user.id, "verify")
    db.commit()
    # No email provider is configured. In development the token is returned so
    # the flow can be tested; in production it must be delivered out of band.
    if settings.dev_auth_tokens:
        return {"message": "Verification token issued", "token": token}
    return {"message": "If email delivery is configured, a verification link has been sent"}


@router.post("/auth/request-password-reset")
def request_password_reset(email: str, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == email.lower()))
    if not user:
        return {"message": "If the account exists, a reset link has been issued"}
    token = _issue_token(db, user.id, "reset")
    db.commit()
    if settings.dev_auth_tokens:
        return {"message": "Reset token issued", "token": token}
    return {"message": "If the account exists, a reset link has been issued"}


@router.post("/auth/reset-password")
def reset_password(token: str, new_password: str, db: Session = Depends(get_db)):
    row = db.scalar(select(AuthToken).where(AuthToken.token_hash == _token_hash(token),
                                            AuthToken.purpose == "reset"))
    if not row or not _not_expired(row):
        raise HTTPException(400, "Invalid or expired reset token")
    if len(new_password) < 12 or len(new_password) > 128:
        raise HTTPException(400, "Password must be 12-128 characters")
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(new_password)
    row.used_at = datetime.now(timezone.utc)
    record(db, user, "password_reset", "user", user.id)
    db.commit()
    return {"message": "Password updated"}


@router.post("/public/contact", status_code=201)
def contact(data: ContactIn, db: Session = Depends(get_db)):
    msg = ContactMessage(**data.model_dump())
    db.add(msg)
    db.flush()
    for admin in db.scalars(select(User).where(User.role.in_(["admin", "super_admin"]))).all():
        notify(db, admin.id, "New contact message", f"{data.name}: {data.subject}",
               kind="contact", request_id=None)
    db.commit()
    return {"id": msg.id, "message": "Thank you. Your message has been recorded."}


@router.get("/admin/contact-messages")
def contact_messages(db: Session = Depends(get_db), user: User = Depends(current_user)):
    if user.role not in {"admin", "super_admin", "manager"}:
        raise HTTPException(403, "Insufficient permissions")
    rows = db.scalars(select(ContactMessage).order_by(ContactMessage.created_at.desc()).limit(500)).all()
    return [{"id": m.id, "name": m.name, "email": m.email, "subject": m.subject,
             "message": m.message, "is_read": m.is_read, "created_at": m.created_at} for m in rows]
