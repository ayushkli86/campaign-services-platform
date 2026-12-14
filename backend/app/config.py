from email.utils import parseaddr
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    secret_key: str = "development-only-change-me"
    database_url: str = "sqlite:///./campaign.db"
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_pool_timeout: int = 10
    db_pool_recycle: int = 1800
    redis_url: str = "redis://localhost:6379/0"
    access_token_minutes: int = 60
    admin_email: str = "admin@example.com"
    admin_password: str = "ChangeThisImmediately123!"
    aakash_sms_base_url: str = "https://sms.aakashsms.com"
    aakash_sms_auth_token: str = ""
    aakash_sms_sender: str = ""
    cors_origins: str = "http://localhost:5173"
    upload_dir: str = "./uploads"
    max_upload_bytes: int = 104857600
    dev_auth_tokens: bool = False
    auto_create_tables: bool = True
    rate_limit_enabled: bool = True
    trust_proxy_headers: bool = False
    public_app_url: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_starttls: bool = True
    smtp_ssl: bool = False
    smtp_timeout: int = 8
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@example.com"

    @model_validator(mode="after")
    def validate_production_settings(self):
        if "app_env" not in self.model_fields_set:
            raise ValueError("APP_ENV must be explicitly set to development or production")

        normalized_env = self.app_env.strip().lower()
        if normalized_env not in {"development", "production"}:
            raise ValueError("APP_ENV must be either development or production")
        self.app_env = normalized_env

        if self.app_env != "production":
            return self

        problems = []
        if not 1 <= self.db_pool_size <= 50:
            problems.append("DB_POOL_SIZE must be between 1 and 50")
        if not 0 <= self.db_max_overflow <= 100:
            problems.append("DB_MAX_OVERFLOW must be between 0 and 100")
        if not 1 <= self.db_pool_timeout <= 60:
            problems.append("DB_POOL_TIMEOUT must be between 1 and 60 seconds")
        if not 60 <= self.db_pool_recycle <= 86400:
            problems.append("DB_POOL_RECYCLE must be between 60 and 86400 seconds")
        if bool(self.vapid_public_key.strip()) != bool(self.vapid_private_key.strip()):
            problems.append("VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be configured together")
        if self.smtp_host:
            if not self.smtp_from:
                problems.append("SMTP_FROM is required when SMTP_HOST is configured")
            public_url = urlsplit(self.public_app_url)
            if (
                public_url.scheme != "https"
                or not public_url.netloc
                or public_url.username
                or public_url.password
                or public_url.query
                or public_url.fragment
                or public_url.path not in ("", "/")
            ):
                problems.append("PUBLIC_APP_URL must be an HTTPS origin when SMTP_HOST is configured")
            sender_address = parseaddr(self.smtp_from)[1]
            if not sender_address or "@" not in sender_address:
                problems.append("SMTP_FROM must contain a valid sender email address")
            if not self.smtp_ssl and not self.smtp_starttls:
                problems.append("SMTP_STARTTLS or SMTP_SSL must be enabled")
            if bool(self.smtp_username) != bool(self.smtp_password):
                problems.append("SMTP_USERNAME and SMTP_PASSWORD must be configured together")
            if self.smtp_ssl and self.smtp_starttls:
                problems.append("SMTP_SSL and SMTP_STARTTLS cannot both be enabled")
        if not 1 <= self.smtp_port <= 65535:
            problems.append("SMTP_PORT must be between 1 and 65535")
        if not 2 <= self.smtp_timeout <= 30:
            problems.append("SMTP_TIMEOUT must be between 2 and 30 seconds")
        if len(self.secret_key) < 32 or self.secret_key == "development-only-change-me":
            problems.append("SECRET_KEY must be a unique random value of at least 32 characters")
        if self.admin_password == "ChangeThisImmediately123!" or len(self.admin_password) < 16:
            problems.append("ADMIN_PASSWORD must be unique and at least 16 characters")
        if len(self.admin_password.encode("utf-8")) > 72:
            problems.append("ADMIN_PASSWORD must not exceed 72 UTF-8 bytes for bcrypt compatibility")
        if self.admin_email.lower() == "admin@example.com":
            problems.append("ADMIN_EMAIL must be changed from the development default")
        if not self.database_url.lower().startswith(("postgresql://", "postgresql+psycopg://")):
            problems.append("DATABASE_URL must use PostgreSQL in production")
        if self.auto_create_tables:
            problems.append("AUTO_CREATE_TABLES must be disabled; apply Alembic migrations")
        if self.dev_auth_tokens:
            problems.append("DEV_AUTH_TOKENS must be disabled")
        if not self.rate_limit_enabled:
            problems.append("RATE_LIMIT_ENABLED must be enabled")
        origins = [origin.strip().lower() for origin in self.cors_origins.split(",") if origin.strip()]
        if not origins or "*" in origins or any(
            "localhost" in origin or "127.0.0.1" in origin for origin in origins
        ):
            problems.append("CORS_ORIGINS must contain explicit production origins only")
        raw_upload_path = Path(self.upload_dir) if self.upload_dir else None
        if (
            raw_upload_path is None
            or not raw_upload_path.is_absolute()
            or any(part.lower() in {"public_html", "www"} for part in raw_upload_path.parts)
        ):
            problems.append("UPLOAD_DIR must be an absolute path outside public web directories")

        if problems:
            raise ValueError("Unsafe production configuration: " + "; ".join(problems))
        return self

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
