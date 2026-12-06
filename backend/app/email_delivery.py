"""Small synchronous SMTP transport for transactional account email.

No provider SDK or background service is required. Configure SMTP credentials
through the hosting environment, never through the general settings API.
"""
from email.message import EmailMessage
import logging
import smtplib
import ssl
from sqlalchemy import select

from app.config import settings

logger = logging.getLogger(__name__)


class EmailDeliveryError(RuntimeError):
    """Raised when transactional email cannot be sent safely."""


def email_is_configured() -> bool:
    return bool(
        settings.smtp_host
        and settings.smtp_from
        and settings.public_app_url
        and (settings.smtp_ssl or settings.smtp_starttls)
    )


def stage_notification_email(db, user_id: int, request_id: int | None, *, kind: str, event_id: str) -> None:
    """Stage a privacy-safe email job in the same transaction as its event."""
    if not email_is_configured():
        return
    from app.models import NotificationOutbox, NotificationPreference, User
    from app.utils import notification_category

    user = db.get(User, int(user_id))
    if not user or not user.is_active:
        return
    preference = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id))
    if not preference or not preference.email_enabled:
        return
    category = notification_category(kind)
    categories = preference.categories if isinstance(preference.categories, dict) else {}
    if not categories.get(category, category != "marketing"):
        return
    already_staged = db.scalar(select(NotificationOutbox.id).where(
        NotificationOutbox.event_id == event_id,
        NotificationOutbox.user_id == user.id,
        NotificationOutbox.subscription_id.is_(None),
        NotificationOutbox.channel == "email",
    ).limit(1))
    if already_staged is not None:
        return
    role_base = "/client" if user.role == "client" else "/admin"
    target_url = f"{role_base}/projects/{int(request_id)}" if request_id is not None else f"{role_base}/notifications"
    db.add(NotificationOutbox(
        event_id=event_id,
        user_id=user.id,
        subscription_id=None,
        channel="email",
        title="Campaign Services update",
        body="Sign in to Campaign Services to view the latest update.",
        target_url=target_url,
        category=category,
        status="pending",
        attempts=0,
        max_attempts=6,
    ))
    db.flush()


def send_transactional_email(recipient: str, subject: str, text_body: str, html_body: str) -> None:
    if not email_is_configured():
        raise EmailDeliveryError("Transactional email is not configured")

    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(text_body)
    message.add_alternative(html_body, subtype="html")

    try:
        context = ssl.create_default_context()
        if settings.smtp_ssl:
            with smtplib.SMTP_SSL(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.smtp_timeout,
                context=context,
            ) as smtp:
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
        else:
            with smtplib.SMTP(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.smtp_timeout,
            ) as smtp:
                smtp.ehlo()
                if settings.smtp_starttls:
                    smtp.starttls(context=context)
                    smtp.ehlo()
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        # Log only the exception class. Never log recipient, host, credentials,
        # message content or the provider response.
        logger.warning("Transactional email delivery failed (%s)", type(exc).__name__)
        raise EmailDeliveryError("Transactional email delivery failed") from exc
