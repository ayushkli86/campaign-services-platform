# Backend configuration reference

The backend uses Pydantic Settings. Environment variable names are uppercase; they map to fields in `backend/app/config.py`. Do not commit real credentials.

## Core application

| Variable | Purpose | Production guidance |
| --- | --- | --- |
| `APP_ENV` | Runtime environment | Must be explicitly set to `production` |
| `SECRET_KEY` | Signs application tokens | Unique random value, at least 32 characters |
| `DATABASE_URL` | SQLAlchemy database connection | PostgreSQL URL; use provider-issued credentials |
| `REDIS_URL` | Redis connection setting | Redis is present in configuration/Compose; do not assume a worker consumes it |
| `ACCESS_TOKEN_MINUTES` | Access-token lifetime | Choose a bounded session lifetime |
| `AUTO_CREATE_TABLES` | Development schema creation | Set to `0`; use Alembic in production |
| `DEV_AUTH_TOKENS` | Development-only token behavior | Must be disabled |
| `RATE_LIMIT_ENABLED` | API rate limiting | Must be enabled |
| `CORS_ORIGINS` | Allowed browser origins | Explicit HTTPS origins; no wildcard |
| `TRUST_PROXY_HEADERS` | Trust forwarded proxy headers | Enable only when trusted proxy behavior is confirmed |
| `APP_ROOT_PATH` | ASGI mount prefix | Match the cPanel/Passenger mount, e.g. `/api` |

## Administrator bootstrap

| Variable | Purpose |
| --- | --- |
| `ADMIN_EMAIL` | Initial administrator email |
| `ADMIN_PASSWORD` | Initial administrator password |

Use unique values. Production validation rejects the development defaults and requires a strong password. After bootstrap, follow the application's account/password lifecycle; do not reuse bootstrap credentials.

## File storage

| Variable | Purpose |
| --- | --- |
| `UPLOAD_DIR` | Private upload directory |
| `MAX_UPLOAD_BYTES` | Maximum upload size in bytes |

Production upload storage must be an absolute path outside `public_html` and other public web roots. Back up private files together with the database and verify restoration.

## SMS integration

| Variable | Purpose |
| --- | --- |
| `AAKASH_SMS_BASE_URL` | Provider API base URL |
| `AAKASH_SMS_AUTH_TOKEN` | Provider credential; keep secret |
| `AAKASH_SMS_SENDER` | Approved sender identity |

Live SMS should remain disabled until the provider account, API contract, sender permissions, throughput, and reconciliation process are verified. Client submission and campaign approval must not trigger sending.

## Email

| Variable | Purpose |
| --- | --- |
| `PUBLIC_APP_URL` | Public HTTPS application origin |
| `SMTP_HOST`, `SMTP_PORT` | SMTP server and port |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | Optional paired credentials |
| `SMTP_FROM` | Verified sender identity |
| `SMTP_STARTTLS`, `SMTP_SSL` | Transport security mode |
| `SMTP_TIMEOUT` | Connection timeout, 2–30 seconds |

Production validation requires a valid HTTPS public origin and sender when SMTP is configured. Do not expose SMTP credentials through frontend settings or logs.

## Browser push

| Variable | Purpose |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Public browser application-server key |
| `VAPID_PRIVATE_KEY` | Private VAPID signing key |
| `VAPID_SUBJECT` | Contact URI for push services |

Configure both keys together. The private key must remain server-side. See [WEB_PUSH.md](WEB_PUSH.md) for setup, delivery limitations, and verification.

## Safe setup workflow

1. Copy `.env.example` to a local `.env` for development.
2. Replace development secrets before exposing the service.
3. Keep production secrets in the host's protected environment/secret store.
4. Confirm the database target before migrations or maintenance.
5. Set `AUTO_CREATE_TABLES=0` in production and apply reviewed Alembic migrations.
6. Keep backups outside public directories and verify that they can be restored.
7. Never paste complete secrets or database URLs into logs, tickets, screenshots, or source control.

The cPanel deployment guide contains host-specific environment and release instructions.
