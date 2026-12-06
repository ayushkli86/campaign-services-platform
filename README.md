# Campaign Services Platform

A deployable digital services business platform:
- Public services and portfolio website
- Client registration/login and service requests
- Separate protected admin operations area, with an optional obscured entry URL
- Service-specific queues and project status workflow
- Cross-queue Workflows board with automatic routing by service type
- Manual approval and execution controls
- CSV/Excel recipient import with validation and admin-only merge into unsent campaigns
- Batch photo/source file uploads with private signed downloads
- Separate admin panel for queues, finance, reports, audit logs and inbox
- AakashSMS adapter isolated on the backend
- PostgreSQL, Redis, Docker Compose

## Important scope and production notes

This repository is a runnable foundation, not a fully audited production system. Before handling real election-related campaigns, obtain legal advice on applicable Nepal election, telecom, privacy and advertising rules. Use only appropriately sourced, consented recipient lists; honor opt-outs; do not use the platform for deceptive, coercive, impersonation, voter suppression or unauthorized political targeting.

The SMS adapter uses the documented AakashSMS endpoint shapes described in the project specification. Verify current request fields, authentication, response schema, report semantics, throughput limits and account permissions against your provider account documentation before live sending. Live SMS is disabled unless `AAKASH_SMS_AUTH_TOKEN` is configured. Never commit secrets.

## Run locally

1. Copy `.env.example` to `.env` and change `SECRET_KEY`.
2. Run `docker compose up --build`.
3. API docs: http://localhost:8000/docs
4. Frontend: http://localhost:5173

The backend creates tables on startup for development (`AUTO_CREATE_TABLES=1`,
the default). Production deployments should set `AUTO_CREATE_TABLES=0` and apply
Alembic migrations before starting the app.

## Database migrations

```bash
cd backend
alembic upgrade head      # create or migrate the schema
alembic check             # confirm models match the applied schema
```

Migrations read the same `DATABASE_URL` as the app. The initial revision
`6468beb7302d_initial_schema.py` covers all 24 tables. Seeding of default service
categories and settings is idempotent and runs at startup.

## Bootstrap administrator

After the backend is running:

```bash
docker compose exec backend python -m app.seed_admin
```

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` first. Change the password after first login.

## Roles

- `admin`: full access, user management, settings, manual SMS execution
- `manager`: manage requests/projects and service queues; cannot manage provider secrets
- `staff`: view assigned work and update assigned project progress
- `client`: submit requests and access only their own projects/messages/files

## Core workflow

Client submits a service request -> the request is tagged with its matching queue and operators are notified -> admin/manager reviews in the Workflows board or service queue -> quote is prepared -> client accepts -> authorized staff is assigned -> work is performed -> deliverable is submitted -> client reviews -> admin/manager closes project. Clients remain in their portal after submitting and track live status there; operators opening a client request URL are redirected to the corresponding admin project page. Nothing is assigned, sent, published or charged automatically.

SMS campaigns additionally require explicit admin execution. Client submission, recipient import or campaign approval never sends SMS automatically. A request with uncertain provider outcome is marked `unknown` and is not retried automatically.

Recipient lists can be uploaded as `.csv` or `.xlsx` (a `phone`/`mobile`/`contact_number` column is detected). The server normalizes Nepali numbers, reports invalid and duplicate rows, and never sends from an import endpoint. Administrators can append imported numbers only before submission starts. Source photos are uploaded privately through `/client/files/bulk` after a request is created, and remain available on the project page.

## Backup and restore

```bash
./scripts/backup.sh            # SQLite database + private uploads, keeps 14 sets
./scripts/restore.sh <timestamp>
```


## Tests

```bash
docker run --rm -v "$PWD/backend:/src" -w /src campaign-services-platform-backend \
  python -m pytest -q tests
```

The suite covers authentication, role/client isolation, project workflow,
finance, private files, SMS safety, imports, workflow routing, browser push subscription ownership and transactional push/email outbox delivery (**223 passed, 3 skipped** in the latest full backend run).

The committed browser suite runs against the live Docker stack:

```bash
docker compose up --build -d
./scripts/run_e2e.sh
```

It covers hidden admin routing, the Workflows board, operator redirects, client
submission confirmation, and all 51 public/client/admin pages for browser or
API errors (**3 passed**). Temporary accounts are cleaned up automatically. See
`e2e/README.md` for configuration and `DEVELOPMENT_PROGRESS.md` for the latest
executed results and known gaps.

## Backend documentation

- [Backend configuration](docs/BACKEND_CONFIGURATION.md)
- [Web Push setup and limitations](docs/WEB_PUSH.md)
- [Operations runbook](docs/OPERATIONS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Development progress and known gaps](DEVELOPMENT_PROGRESS.md)

## Cloud deployment

Use a VPS with Docker, persistent PostgreSQL volume, Redis on a private Docker network, HTTPS reverse proxy, firewall, backups and monitoring. Put object storage behind private signed URLs for real video/photo files; the current implementation stores metadata and supports a private local uploads volume. Do not expose PostgreSQL or Redis publicly.

For shared hosting without Docker, see **[DEPLOY_CPANEL.md](DEPLOY_CPANEL.md)**: the SPA is served at `/` and the API at `/api/v1` through a Passenger WSGI bridge. See **[DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md)** for the truthful implementation status, external credentials still required and remaining production tasks.
