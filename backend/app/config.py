from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_env: str = "development"
    secret_key: str = "development-only-change-me"
    database_url: str = "sqlite:///./campaign.db"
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
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
