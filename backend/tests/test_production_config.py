import pytest
from pydantic import ValidationError

from app.config import Settings


def production_settings(**overrides):
    values = {
        "app_env": "production",
        "secret_key": "a-unique-production-secret-key-with-more-than-32-bytes",
        "database_url": "postgresql+psycopg://app:secret@db.example.com:5432/campaign",
        "admin_email": "ops@example.com",
        "admin_password": "a-unique-strong-admin-password",
        "cors_origins": "https://portal.example.com",
        "upload_dir": "/home/account/private_uploads",
        "auto_create_tables": False,
        "dev_auth_tokens": False,
        "rate_limit_enabled": True,
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


def test_valid_postgresql_production_settings_are_accepted():
    settings = production_settings()
    assert settings.app_env == "production"
    assert settings.database_url.startswith("postgresql+psycopg://")


def test_production_rejects_sqlite_database_url():
    with pytest.raises(ValidationError, match="DATABASE_URL must use PostgreSQL"):
        production_settings(database_url="sqlite:////home/account/campaign.db")


def test_production_rejects_relative_upload_directory():
    with pytest.raises(ValidationError, match="UPLOAD_DIR must be an absolute path"):
        production_settings(upload_dir="uploads")


def test_production_rejects_upload_directory_under_public_web_root():
    with pytest.raises(ValidationError, match="UPLOAD_DIR must be an absolute path"):
        production_settings(upload_dir="/home/account/public_html/uploads")


def test_production_rejects_bcrypt_incompatible_admin_password():
    with pytest.raises(ValidationError, match="72 UTF-8 bytes"):
        production_settings(admin_password="x" * 73)


def test_app_environment_must_be_explicit(monkeypatch):
    monkeypatch.delenv("APP_ENV", raising=False)
    with pytest.raises(ValidationError, match="APP_ENV must be explicitly set"):
        Settings(_env_file=None)


@pytest.mark.parametrize("environment", ["staging", "prod", "production-debug", "developement", ""])
def test_unsupported_app_environments_are_rejected(environment):
    with pytest.raises(ValidationError, match="APP_ENV must be either development or production"):
        Settings(_env_file=None, app_env=environment)


def test_app_environment_is_normalized_before_security_checks():
    settings = production_settings(app_env=" Production ")
    assert settings.app_env == "production"

    development = Settings(_env_file=None, app_env=" DEVELOPMENT ")
    assert development.app_env == "development"
    assert development.auto_create_tables is True


def test_smtp_configuration_requires_sender_and_public_https_url():
    with pytest.raises(ValidationError, match="SMTP_FROM is required"):
        production_settings(smtp_host="smtp.example.com")

    with pytest.raises(ValidationError, match="PUBLIC_APP_URL must be an HTTPS origin"):
        production_settings(
            smtp_host="smtp.example.com",
            smtp_from="noreply@example.com",
            public_app_url="http://portal.example.com",
        )

    with pytest.raises(ValidationError, match="PUBLIC_APP_URL must be an HTTPS origin"):
        production_settings(
            smtp_host="smtp.example.com",
            smtp_from="noreply@example.com",
            public_app_url="https://portal.example.com/path",
        )

    with pytest.raises(ValidationError, match="SMTP_FROM must contain a valid sender"):
        production_settings(
            smtp_host="smtp.example.com",
            smtp_from="not-an-email",
            public_app_url="https://portal.example.com",
        )

    with pytest.raises(ValidationError, match="SMTP_STARTTLS or SMTP_SSL must be enabled"):
        production_settings(
            smtp_host="smtp.example.com",
            smtp_from="noreply@example.com",
            public_app_url="https://portal.example.com",
            smtp_starttls=False,
            smtp_ssl=False,
        )


def test_smtp_configuration_requires_complete_credentials_and_one_tls_mode():
    common = {
        "smtp_host": "smtp.example.com",
        "smtp_from": "noreply@example.com",
        "public_app_url": "https://portal.example.com",
    }
    with pytest.raises(ValidationError, match="SMTP_USERNAME and SMTP_PASSWORD"):
        production_settings(**common, smtp_username="mailer")

    with pytest.raises(ValidationError, match="cannot both be enabled"):
        production_settings(**common, smtp_ssl=True)
