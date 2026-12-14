# cPanel production deployment

This guide targets the existing FastAPI + React/Vite application with **PostgreSQL as the production database**. The API and SPA can share one domain:

- Frontend: `https://yourdomain.com/`
- API: `https://yourdomain.com/api/v1`
- Python application: cPanel Setup Python App / Passenger
- Database: PostgreSQL supplied by the hosting provider or a reachable managed PostgreSQL service
- Uploads: private directory outside `public_html`

Do not use SQLite for the production deployment described here. If the cPanel provider does not offer PostgreSQL or outbound access to a managed PostgreSQL service, resolve that hosting limitation before deploying; do not silently switch databases.

## 1. Hosting prerequisites

Confirm these with the hosting provider before release:

- Python 3.11 or 3.12 and cPanel Setup Python App / Passenger.
- PostgreSQL database and credentials, including host, port, database name, username, and SSL requirements.
- Outbound database connectivity if PostgreSQL is managed outside cPanel.
- A private application directory and a private upload directory outside `public_html`.
- Sufficient disk space for application files, uploads, and database backups.

The project uses PostgreSQL in production. The `.env.example` and Docker configuration show the expected SQLAlchemy URL shape; replace the example credentials with provider-issued values. Never copy example credentials into production.

## 2. Application layout

Example layout:

```
/home/USER/backend/       <- backend app/, migrations/, passenger_wsgi.py
/home/USER/backend/uploads/ <- private uploads; never public
/home/USER/public_html/            <- contents of frontend/dist/
/home/USER/csp-source/             <- reviewed Git checkout and release scripts
```

Do not upload `.env`, `.git`, `node_modules`, `__pycache__`, local databases, or development/test data into `public_html`.

## 3. Create the cPanel Python application

In **Setup Python App**:

| Setting | Value |
| --- | --- |
| Python version | 3.11 or 3.12 |
| Application root | `/home/USER/backend` |
| Application URL | `yourdomain.com/api` |
| Startup file | `passenger_wsgi.py` |
| Entry point | `application` |

The Passenger adapter bridges the ASGI FastAPI app to the WSGI interface. When mounted at `/api`, the app must restore that mount prefix consistently. Keep the configured `APP_ROOT_PATH` aligned with the adapter and cPanel mount path.

Install backend requirements into the virtual environment created by cPanel:

```bash
source /home/USER/virtualenv/backend/3.12/bin/activate
pip install -r /home/USER/backend/requirements.txt
```

Use the exact virtualenv path shown by cPanel. When `requirements.txt` changes, install the reviewed requirements into this virtualenv before running the release script; the script copies the requirements file and checks that the new application imports, but it does not run an unreviewed package installation during release.

## 4. Production environment

Set environment variables in cPanel's Python application configuration. cPanel's web-process environment is not inherited by a separate SSH terminal session. `scripts/deploy-cpanel.sh` therefore sets `APP_ENV`, `APP_ROOT_PATH=/api`, `AUTO_CREATE_TABLES=0`, `DEV_AUTH_TOKENS=0` and `RATE_LIMIT_ENABLED=1` itself and builds `DATABASE_URL` itself (see section 7). All other values (`SECRET_KEY`, `CORS_ORIGINS`, `UPLOAD_DIR`, `ADMIN_*`, `PUBLIC_APP_URL`, SMTP) are read from `/home/USER/backend/.env`, so that file must contain them.

| Variable | Requirement |
| --- | --- |
| `APP_ENV` | `production` |
| `APP_ROOT_PATH` | `/api` (must match the cPanel Application URL mount) |
| `SECRET_KEY` | Unique random value, at least 32 characters |
| `DATABASE_URL` | Provider-issued PostgreSQL SQLAlchemy URL, e.g. `postgresql+psycopg://USER:PASSWORD@127.0.0.1:5432/DBNAME`. Use `127.0.0.1`, not `localhost` (which can resolve to IPv6 `::1`). The release script ignores this value for the deploy and builds its own. |
| `DB_POOL_SIZE` | 10 persistent PostgreSQL connections per application process by default. |
| `DB_MAX_OVERFLOW` | 20 temporary connections above the pool by default; combined default ceiling is 30 checked-out connections per process. |
| `DB_POOL_TIMEOUT` | 10 seconds to wait for a database connection before returning an error. |
| `DB_POOL_RECYCLE` | 1800 seconds; recycle older idle connections to avoid stale hosting-provider connections. |
| `AUTO_CREATE_TABLES` | `0` |
| `DEV_AUTH_TOKENS` | `0` |
| `RATE_LIMIT_ENABLED` | `1` |
| `CORS_ORIGINS` | Exact production origin, e.g. `https://yourdomain.com` |
| `UPLOAD_DIR` | Absolute private path outside public web directories |
| `ADMIN_EMAIL` | Unique administrator email |
| `ADMIN_PASSWORD` | Unique strong password, at least 16 characters |
| `ACCESS_TOKEN_MINUTES` | Choose an appropriate session lifetime |
| `TRUST_PROXY_HEADERS` | `0` unless the hosting provider's trusted proxy behavior is confirmed |
| `AAKASH_SMS_AUTH_TOKEN` | Empty until the provider account and sending permissions are deliberately configured |
| `PUBLIC_APP_URL` | Exact public HTTPS frontend origin, e.g. `https://portal.example.com` (required when SMTP is enabled) |
| `SMTP_HOST` | Provider-issued SMTP host; leave empty until a sender account is approved |
| `SMTP_PORT` | `587` for STARTTLS, or `465` for implicit TLS |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | Optional provider credentials; set both or neither, only in cPanel environment variables |
| `SMTP_FROM` | Verified sender identity supplied by the email provider |
| `SMTP_STARTTLS` | `1` for port 587; set `0` when using implicit TLS |
| `SMTP_SSL` | `0` for STARTTLS; set `1` when using implicit TLS on port 465 |
| `SMTP_TIMEOUT` | `8` seconds by default; allowed range 2–30 seconds |
| `VAPID_PUBLIC_KEY` | Optional public Web Push key; configure together with the private key |
| `VAPID_PRIVATE_KEY` | Optional private Web Push signing key; keep server-side and secret |
| `VAPID_SUBJECT` | Contact URI for push services, normally `mailto:...` |

Web Push is optional. If enabled, install the reviewed `backend/requirements.txt` (which includes `pywebpush`), configure a matching VAPID key pair in the backend environment, serve the frontend over HTTPS, and apply the Alembic revisions through the guarded release process. The service worker is published at `/sw.js`. After restart, verify `/api/v1/push/config` reports `enabled: true`, then test enable, delivery, and unsubscribe using a real supported browser/device. Push delivery is written to the PostgreSQL transactional outbox and sent by a separate one-shot dispatcher; the API does not run a permanent worker. Configure the cron command only after deploying and verifying the dispatcher in staging. See [docs/WEB_PUSH.md](docs/WEB_PUSH.md).

Generate a secret locally with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Do not paste secrets into Git, tickets, chat logs, frontend variables, or files under `public_html`. Do not expose the full `DATABASE_URL` in logs or diagnostic output. SMTP credentials must remain server-side cPanel environment variables and must never be entered through the general settings UI. If SMTP is not configured, production password-reset requests do not create undisclosed tokens and email verification requests fail with a clear delivery-unavailable response. Password-reset responses remain generic to prevent account enumeration.

## 5. PostgreSQL backup and migration policy

Before every production migration:

1. Confirm the exact production database and current Alembic revision.
2. Create a PostgreSQL backup with the hosting provider's backup facility or `pg_dump`.
3. Store it outside `public_html` with restrictive permissions.
4. Verify that the backup is readable and restorable. A successful command exit alone is not a restore test.
5. For a first release or high-risk migration, test restoration into a separate staging database.
6. Record the backup location and the rollback owner before proceeding.

Example custom-format backup (run with provider-approved credentials; avoid putting passwords in shell history):

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > /secure/path/campaign-YYYYMMDD-HHMM.dump
pg_restore --list /secure/path/campaign-YYYYMMDD-HHMM.dump
```

Apply migrations only after reviewing them and verifying the backup:

```bash
cd /home/USER/backend
python -m alembic current
python -m alembic heads
python -m alembic upgrade head
python -m alembic current
```

Never use runtime `create_all()` for production schema changes. Do not assume that restoring application source rolls back a database migration. Database rollback must follow the reviewed PostgreSQL restore/recovery plan.

## 6. Build and publish the frontend

Build on a trusted development/release machine with Node.js:

```bash
cd frontend
npm ci
npm run build
```

The production build should use `VITE_API_URL=/api/v1` (as configured in `frontend/.env.production`). Upload the **contents** of `frontend/dist/` into `public_html`, not the `dist` directory itself.

Merge the SPA fallback rules into the existing `.htaccess`; preserve any Passenger directives already installed by cPanel:

```apache
RewriteEngine On
RewriteCond %{REQUEST_URI} !^/api/
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ /index.html [L]
```

The API path must not be rewritten to the SPA. Test direct navigation to representative client and admin deep links after publishing.

A custom admin URL is only a discoverability measure. It is not an authorization boundary; all permissions must remain enforced by the API.

## 7. Guarded release script

`scripts/deploy-cpanel.sh` is the **only** supported production release entry point. Do not run any older launcher (for example `deploy-production.sh` or `run-cpanel-deploy.py`) and do not leave them in the release checkout: untracked files make the Git checkout dirty and the script refuses to run. The script does not pull code automatically. Before it asks for any secret it requires:

- A reviewed, clean Git checkout on `main` (no uncommitted or untracked files). `frontend/dist/` is tracked, so commit a rebuilt `dist` before releasing.
- A built `frontend/dist/`.
- An existing cPanel app root containing `passenger_wsgi.py`, `alembic.ini` and `requirements.txt`, and the cPanel Python executable.
- A non-empty PostgreSQL backup less than 24 hours old: the newest `*.dump` in `$HOME/private-backups/`, or the file named by `DATABASE_BACKUP_FILE`.

The script deliberately ignores any `DATABASE_URL` exported by the calling shell or a launcher. It prompts (hidden) for the PostgreSQL password of `communi_csp_prod`, builds the URL itself for `127.0.0.1:5432`, database `communi_campaignapp`, verifies the connection, and confirms that the application's own settings resolve to exactly that target before running Alembic. Type `YES` to confirm the backup is restorable and `DEPLOY` to publish.

Review the script and its target paths before execution. Example:

```bash
cd /home/USER/csp-source
git status --short   # must print nothing
./scripts/deploy-cpanel.sh
```

The script defaults to `$HOME/backend`, `$HOME/public_html`, and `$HOME/virtualenv/backend/3.12/bin/python`; override these with `APP_DIR`, `WEB_DIR`, and `PYTHON_BIN` only if cPanel shows different paths. It stages the backend, preserves host-specific `.htaccess` directives outside the marked Campaign Platform block, publishes the SPA entry point last, and stores rollback copies under `$APP_DIR/.release-backups` (outside `public_html`). Once Alembic is invoked, the script deliberately does not restore old backend code automatically: inspect the database revision and recovery plan before proceeding. It does not restart the cPanel Python application. Restart manually from **Setup Python App** only after reviewing the release output. Keep the source and frontend backups until health checks and role-based workflows pass.

If deployment fails, inspect the database's Alembic revision before restarting. Before Alembic is invoked, the script can restore backend source files. After Alembic is invoked, it leaves the new backend in place because the database may have advanced; it cannot automatically reverse a PostgreSQL migration.

## 8. Post-release verification

Verify from outside the server. `/api/health` is a liveness check; `/api/ready` also checks PostgreSQL and returns HTTP 503 without exposing connection details when the database is unavailable:

```bash
curl -fsS https://yourdomain.com/api/health
curl -fsS https://yourdomain.com/api/ready
curl -fsS https://yourdomain.com/api/v1/public/services
```

Then test manually with separate accounts:

- Admin: dashboard, enquiry inbox, client overview, staff management, billing, audit history.
- Manager: client handling, project assignment, follow-ups, quotations and approvals.
- Staff: only assigned requests and follow-ups; no access to another staff member's private work.
- Client: only their own requests, messages, invoices, payments and deliverables.

Also test file uploads/downloads, expired sessions, invalid permissions, form validation, mobile layouts, and recovery after a temporary database or network interruption. Do not test real SMS delivery until an authorized operator has configured the provider and explicitly approved a controlled test.

## 9. Operational notes

- Keep uploads and backups outside `public_html`.
- Use provider-supported PostgreSQL backup scheduling and periodically test restores.
- Restrict filesystem permissions to the cPanel account.
- Keep `SECRET_KEY`, database credentials, and provider tokens out of source control.
- The current cPanel deployment uses a single Python application process. The rate limiter is process-local; it is not a distributed rate limiter.
- SQLAlchemy's default PostgreSQL pool allows up to 30 checked-out connections per application process (10 pooled + 20 overflow). This is a connection ceiling, not a guarantee of 30-user capacity. Confirm the PostgreSQL account's connection allowance before increasing it; if the provider allows fewer connections, lower `DB_POOL_SIZE` and `DB_MAX_OVERFLOW`. If multiple application processes are enabled later, multiply the ceiling by the process count.
- Do not add Redis, Docker, extra workers, or paid services unless measured production needs justify them.
- Email, SMS, and push delivery must be explicitly configured. Client submissions and approvals do not automatically send external messages.
- Monitor application errors, database connection health, disk usage, upload growth, and backup completion.
- API responses include `X-Request-ID` for support correlation and `Server-Timing: app;dur=...` for application request duration. The backend logs server exceptions, HTTP 5xx responses, and requests taking at least two seconds without logging request bodies or secrets. Retain these logs long enough to diagnose intermittent failures.

## 10. Known release gates

The following are not considered complete until verified against the actual hosting provider and production-like PostgreSQL environment:

- PostgreSQL connectivity, SSL mode, permissions, and migration behavior.
- Backup restoration into a separate database.
- cPanel Passenger startup and mount-path behavior.
- Upload and download permissions on the production filesystem.
- Role-based browser walkthroughs and full client workflow regression.
- A tested source rollback and a separately documented database recovery procedure.
