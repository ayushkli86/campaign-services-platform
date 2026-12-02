import pytest

from app.config import settings
from app.email_delivery import EmailDeliveryError, send_transactional_email


def test_smtp_transport_uses_starttls_and_sends_plain_and_html(monkeypatch):
    sent = []
    events = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            events.append(("connect", host, port, timeout))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            events.append(("close",))

        def ehlo(self):
            events.append(("ehlo",))

        def starttls(self, context):
            events.append(("starttls", context.check_hostname))

        def login(self, username, password):
            events.append(("login", username, password))

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_from", "Campaign Services <noreply@example.test>")
    monkeypatch.setattr(settings, "public_app_url", "https://campaign.example.test")
    monkeypatch.setattr(settings, "smtp_username", "mailer")
    monkeypatch.setattr(settings, "smtp_password", "test-only-password")
    monkeypatch.setattr(settings, "smtp_timeout", 8)
    monkeypatch.setattr(settings, "smtp_ssl", False)
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr("app.email_delivery.smtplib.SMTP", FakeSMTP)

    send_transactional_email(
        "client@example.test", "Reset your password", "Plain text link", "<p>HTML link</p>"
    )

    assert [event[0] for event in events] == ["connect", "ehlo", "starttls", "ehlo", "login", "close"]
    assert sent[0]["To"] == "client@example.test"
    assert sent[0]["Subject"] == "Reset your password"
    assert sent[0].get_body(preferencelist=("plain",)).get_content().strip() == "Plain text link"
    assert "<p>HTML link</p>" in sent[0].get_body(preferencelist=("html",)).get_content()


def test_smtp_ssl_uses_encrypted_transport(monkeypatch):
    events = []

    class FakeSMTPSSL:
        def __init__(self, host, port, timeout, context):
            events.append((host, port, timeout, context.check_hostname))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def send_message(self, message):
            events.append(message["Subject"])

    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_port", 465)
    monkeypatch.setattr(settings, "smtp_from", "noreply@example.test")
    monkeypatch.setattr(settings, "public_app_url", "https://campaign.example.test")
    monkeypatch.setattr(settings, "smtp_username", "")
    monkeypatch.setattr(settings, "smtp_password", "")
    monkeypatch.setattr(settings, "smtp_timeout", 8)
    monkeypatch.setattr(settings, "smtp_ssl", True)
    monkeypatch.setattr(settings, "smtp_starttls", False)
    monkeypatch.setattr("app.email_delivery.smtplib.SMTP_SSL", FakeSMTPSSL)

    send_transactional_email("client@example.test", "Verify email", "Text", "<p>HTML</p>")
    assert events[0] == ("smtp.example.test", 465, 8, True)
    assert events[1] == "Verify email"


def test_smtp_transport_fails_closed_when_not_configured(monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "smtp_from", "")
    monkeypatch.setattr(settings, "public_app_url", "")
    with pytest.raises(EmailDeliveryError):
        send_transactional_email("client@example.test", "Subject", "Text", "<p>HTML</p>")
