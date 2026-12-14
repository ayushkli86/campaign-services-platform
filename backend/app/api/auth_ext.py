import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from html import escape
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.audit import record
from app.config import settings
from app.email_delivery import EmailDeliveryError, email_is_configured, send_transactional_email
from app.db import get_db
from app.models import AuthToken, ContactMessage, User, UserProfile
from app.schemas import (ContactCloseIn, ContactConvertIn, ContactIn, ProfileIn,
                         PasswordResetIn, PasswordResetRequestIn, VerifyEmailIn)
from app.security import current_user, hash_password, require_roles, verify_password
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


def _account_email_link(path: str, token: str) -> str:
    base = settings.public_app_url.rstrip("/")
    return f"{base}{path}#{urlencode({'token': token})}"


def _account_email_content(name: str, action: str, link: str) -> tuple[str, str]:
    safe_name = escape(name or "there")
    safe_link = escape(link, quote=True)
    text_body = (
        f"Hello {name or 'there'},\n\n"
        f"Use this link to {action}:\n{link}\n\n"
        "If you did not request this, you can ignore this message.\n"
        "This link expires in 24 hours."
    )
    html_body = (
        '<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172b25">'
        f"<p>Hello {safe_name},</p><p>Use the secure link below to {escape(action)}.</p>"
        f'<p><a href="{safe_link}" style="display:inline-block;padding:12px 18px;'
        'background:#176b55;color:#fff;text-decoration:none;border-radius:6px">Continue</a></p>'
        '<p>If you did not request this, you can ignore this message. '
        'The link expires in 24 hours.</p></div>'
    )
    return text_body, html_body


def _invalidate_issued_token(db, token: str) -> None:
    row = db.scalar(select(AuthToken).where(AuthToken.token_hash == _token_hash(token)))
    if row and row.used_at is None:
        row.used_at = datetime.now(timezone.utc)
        db.commit()


def _issue_token(db, user_id: int, purpose: str, hours: int = 24) -> str:
    now = datetime.now(timezone.utc)
    # Lock the owner row as well as existing tokens. This serializes concurrent
    # token reissues even when the user has no active token rows yet.
    db.scalar(select(User.id).where(User.id == user_id).with_for_update())
    active_tokens = db.scalars(
        select(AuthToken).where(
            AuthToken.user_id == user_id,
            AuthToken.purpose == purpose,
            AuthToken.used_at.is_(None),
        ).with_for_update()
    ).all()
    for active in active_tokens:
        active.used_at = now
    token = secrets.token_urlsafe(32)
    db.add(AuthToken(user_id=user_id, token_hash=_token_hash(token), purpose=purpose,
                     expires_at=now + timedelta(hours=hours)))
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
def verify_email(data: VerifyEmailIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = db.scalar(select(AuthToken).where(AuthToken.token_hash == _token_hash(data.token),
                                            AuthToken.purpose == "verify").with_for_update())
    if not row or row.user_id != user.id or not _not_expired(row):
        raise HTTPException(400, "Invalid or expired verification token")
    p = get_or_create_profile(db, user)
    p.email_verified = True
    row.used_at = datetime.now(timezone.utc)
    db.commit()
    return {"email_verified": True}


@router.post("/auth/request-email-verification")
def request_verification(db: Session = Depends(get_db), user: User = Depends(current_user)):
    if not settings.dev_auth_tokens and not email_is_configured():
        raise HTTPException(503, "Email delivery is not configured. Contact the site administrator.")
    token = _issue_token(db, user.id, "verify")
    db.commit()
    if settings.dev_auth_tokens:
        return {"message": "Verification token issued", "token": token}

    link = _account_email_link("/verify-email", token)
    text_body, html_body = _account_email_content(user.name, "verify your email address", link)
    try:
        send_transactional_email(user.email, "Verify your email address", text_body, html_body)
    except EmailDeliveryError:
        _invalidate_issued_token(db, token)
        raise HTTPException(503, "Verification email could not be sent. Try again later.")
    return {"message": "Verification email sent. Check your inbox."}


@router.post("/auth/request-password-reset")
def request_password_reset(data: PasswordResetRequestIn, db: Session = Depends(get_db)):
    generic_message = "If the account exists and email delivery is configured, a reset link will be sent."
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    if not user or not user.is_active:
        return {"message": generic_message}
    if not settings.dev_auth_tokens and not email_is_configured():
        return {"message": generic_message}

    token = _issue_token(db, user.id, "reset")
    db.commit()
    if settings.dev_auth_tokens:
        return {"message": "Reset token issued", "token": token}

    link = _account_email_link("/reset-password", token)
    text_body, html_body = _account_email_content(user.name, "reset your password", link)
    try:
        send_transactional_email(user.email, "Reset your password", text_body, html_body)
    except EmailDeliveryError:
        _invalidate_issued_token(db, token)
        # Keep the same response for known and unknown accounts.
        return {"message": generic_message}
    return {"message": generic_message}


@router.post("/auth/reset-password")
def reset_password(data: PasswordResetIn, db: Session = Depends(get_db)):
    row = db.scalar(select(AuthToken).where(AuthToken.token_hash == _token_hash(data.token),
                                            AuthToken.purpose == "reset").with_for_update())
    if not row or not _not_expired(row):
        raise HTTPException(400, "Invalid or expired reset token")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(400, "Invalid or expired reset token")
    user.password_hash = hash_password(data.new_password)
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
    # Resolve all matching accounts in one query instead of issuing one query
    # per enquiry (the previous implementation could make 501 queries).
    emails = {message.email.strip().lower() for message in rows if message.email}
    matches = {}
    if emails:
        users = db.scalars(select(User).where(func.lower(User.email).in_(emails))).all()
        matches = {account.email.lower(): account for account in users}
    output = []
    for message in rows:
        match = matches.get(message.email.strip().lower()) if message.email else None
        output.append({
            "id": message.id,
            "name": message.name,
            "email": message.email,
            "subject": message.subject,
            "message": message.message,
            "is_read": message.is_read,
            "status": message.status,
            "converted_to_client_id": message.converted_to_client_id,
            "matched_client": (
                {"id": match.id, "name": match.name, "role": match.role}
                if match else None
            ),
            "created_at": message.created_at,
            "handled_at": message.handled_at,
        })
    return output


@router.post("/admin/contact-messages/{message_id}/review")
def review_contact_message(
    message_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "super_admin", "manager")),
):
    message = db.get(ContactMessage, message_id)
    if not message:
        raise HTTPException(404, "Contact message not found")
    if message.status == "converted":
        raise HTTPException(409, "This enquiry has already been converted")
    if message.status == "closed":
        raise HTTPException(409, "This enquiry is closed")
    if message.status == "new":
        message.status = "reviewed"
        message.is_read = True
        message.handled_by = user.id
        message.handled_at = datetime.now(timezone.utc)
        record(db, user, "contact_reviewed", "contact_message", message.id, "new", "reviewed")
        db.commit()
    return {"id": message.id, "status": message.status}


@router.post("/admin/contact-messages/{message_id}/close")
def close_contact_message(
    message_id: int,
    data: ContactCloseIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "super_admin", "manager")),
):
    message = db.get(ContactMessage, message_id)
    if not message:
        raise HTTPException(404, "Contact message not found")
    if message.status == "converted":
        raise HTTPException(409, "A converted enquiry cannot be closed")
    if message.status == "closed":
        raise HTTPException(409, "This enquiry is already closed")
    previous = message.status
    message.status = "closed"
    message.is_read = True
    message.handled_by = user.id
    message.handled_at = datetime.now(timezone.utc)
    record(
        db, user, "contact_closed", "contact_message", message.id,
        previous, f"closed: {data.reason.strip()}",
    )
    db.commit()
    return {"id": message.id, "status": message.status}


@router.post("/admin/contact-messages/{message_id}/convert", status_code=200)
def convert_contact_message(
    message_id: int,
    data: ContactConvertIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "super_admin", "manager")),
):
    message = db.scalar(
        select(ContactMessage).where(ContactMessage.id == message_id).with_for_update()
    )
    if not message:
        raise HTTPException(404, "Contact message not found")
    if message.status == "converted" or message.converted_to_client_id:
        raise HTTPException(409, "This enquiry has already been converted")
    if message.status == "closed":
        raise HTTPException(409, "This enquiry is closed")

    email = message.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if data.existing_client_id is not None:
        if not existing or existing.id != data.existing_client_id or existing.role != "client":
            raise HTTPException(409, "The selected account does not match this enquiry email")
        client = existing
    else:
        if existing:
            if existing.role == "client":
                raise HTTPException(
                    409,
                    detail={
                        "code": "existing_client",
                        "message": "A client account already uses this email. Attach the existing account instead.",
                        "client_id": existing.id,
                    },
                )
            raise HTTPException(409, "This email belongs to a non-client account")
        if not data.password:
            raise HTTPException(422, "A temporary password is required to create a client account")
        if len(data.password.encode("utf-8")) > 72:
            raise HTTPException(422, "Password must be no more than 72 UTF-8 bytes")
        client = User(
            name=message.name.strip(),
            email=email,
            password_hash=hash_password(data.password),
            role="client",
            is_active=True,
        )
        db.add(client)
        db.flush()
        profile = get_or_create_profile(db, client)
        profile.organization = data.organization.strip()

    message.status = "converted"
    message.is_read = True
    message.converted_to_client_id = client.id
    message.handled_by = user.id
    message.handled_at = datetime.now(timezone.utc)
    record(
        db, user, "contact_converted", "contact_message", message.id,
        "enquiry", f"client:{client.id}",
    )
    db.commit()
    return {
        "message_id": message.id,
        "status": message.status,
        "client": {"id": client.id, "name": client.name, "email": client.email},
        "created": data.existing_client_id is None,
    }