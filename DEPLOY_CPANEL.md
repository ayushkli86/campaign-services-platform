# Shared cPanel deployment (no Docker)

This deployment serves the React SPA at `https://yourdomain.com/` and the FastAPI
API at `https://yourdomain.com/api/v1` on the **same domain and same cPanel Python
application**. It does not need Docker, Redis, PostgreSQL or a reverse proxy you
manage yourself.

## 1. What to upload

```
/home/USER/campaign_backend/     <- contents of backend/ (app/, passenger_wsgi.py,
                                    requirements.txt, seed_admin module via app/)
/home/USER/campaign_backend/uploads/   <- private upload directory (create it)
/home/USER/public_html/          <- contents of frontend/dist/
/home/USER/public_html/.htaccess <- copy from deploy/cpanel/public_html/.htaccess
```

Do **not** upload `backend/.env`, `.git`, `node_modules`, `__pycache__` or any
local SQLite database. Keep upload storage **outside** `public_html`.

## 2. Create the Python application in cPanel

In **Setup Python App** (or **Setup Node.js/Python App**):

| Setting | Value |
| --- | --- |
| Python version | 3.11 or 3.12 |
| Application root | `/home/USER/campaign_backend` |
| Application URL | `yourdomain.com/api` |
| Application startup file | `passenger_wsgi.py` |
| Application entry point / callable | `application` |

`passenger_wsgi.py` adapts the ASGI FastAPI app to the WSGI interface Passenger
expects. When cPanel mounts the app at `/api`, it sets `SCRIPT_NAME=/api`; the
adapter restores the full path so the existing `/api/v1/...` routes match. Keep
`APP_ROOT_PATH=/api` in the environment (see below).

Install dependencies in the virtualenv cPanel created for the app (the exact path
is shown in the cPanel UI):

```bash
source /home/USER/virtualenv/campaign_backend/3.12/bin/activate
pip install -r /home/USER/campaign_backend/requirements.txt
```

## 3. Environment variables

Set these in the cPanel Python app's **Environment Variables** section. Do not
commit them to a file in `public_html`.

| Variable | Example | Notes |
| --- | --- | --- |
| `SECRET_KEY` | `<long random string>` | Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Changing it invalidates all JWTs. |
| `DATABASE_URL` | `sqlite:////home/USER/campaign_backend/campaign.db` | Absolute path. Four slashes after `sqlite:` are required. |
| `APP_ROOT_PATH` | `/api` | Tells the WSGI bridge which mount prefix to restore. |
| `ADMIN_EMAIL` | `admin@yourdomain.com` | Used only by the bootstrap command. |
| `ADMIN_PASSWORD` | `<strong unique password>` | Change it immediately after first login. |
| `CORS_ORIGINS` | `https://yourdomain.com` | Same-domain SPA normally needs no CORS, but keep it explicit. |
| `UPLOAD_DIR` | `/home/USER/campaign_backend/uploads` | Private, outside `public_html`. |
| `ACCESS_TOKEN_MINUTES` | `60` | JWT lifetime. |
| `DEV_AUTH_TOKENS` | `0` | Keep disabled in production; email/SMS delivery is not configured. |
| `AUTO_CREATE_TABLES` | `0` | Production must apply Alembic migrations instead of runtime `create_all()`. |
| `RATE_LIMIT_ENABLED` | `1` | Bounds login, import and SMS-execution requests per IP. |
| `TRUST_PROXY_HEADERS` | `0` | Set to `1` only behind a proxy you control that sets `X-Forwarded-For`. |
| `AAKASH_SMS_AUTH_TOKEN` | *(empty)* | Leave empty until the provider format and account permissions are verified. |

No provider token is needed for the internal workflow, and none is ever sent to
the browser.

Apply the database migrations once, from the application root with the same
environment loaded:

```bash
cd /home/USER/campaign_backend
alembic upgrade head
```

Then bootstrap the administrator once, with the same environment loaded:

```bash
cd /home/USER/campaign_backend
python -m app.seed_admin
```

Then use **Restart** in the cPanel Python app UI. Verify:

```bash
curl -s https://yourdomain.com/api/health
curl -s https://yourdomain.com/api/v1/public/services
curl -i -X POST https://yourdomain.com/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@yourdomain.com","password":"<your password>"}'
```

## 4. Build and publish the frontend

On a machine with Node 20+:

```bash
cd frontend
npm install
npm run build          # uses frontend/.env.production -> VITE_API_URL=/api/v1
```

To move the operations panel entry point off the obvious `/admin` URL, set a
private path at build time (it is compiled into the bundle, so this is
discoverability, **not** a security boundary):

```bash
VITE_ADMIN_PATH=/_console/your-private-path npm run build
```

The same pages remain available at `/admin`; both bases require an authenticated
admin/manager/staff session, and every API call is authorised server-side.
Internal admin links are rewritten to whichever base is active, so navigating
inside the hidden panel does not switch back to `/admin`. The SPA fallback rule
below covers hidden deep links too.

Upload the **contents** of `frontend/dist/` (not the `dist` directory itself)
into `public_html`. Then copy `deploy/cpanel/public_html/.htaccess` into
`public_html` and **preserve any Passenger directives cPanel inserted** — merge
the SPA fallback rule below into the existing file rather than replacing those
lines:

```apache
RewriteEngine On
RewriteCond %{REQUEST_URI} !^/api/
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ /index.html [L]
```

`/api/...` is excluded so API requests reach the Python app, while client-side
routes such as `/client/projects/12`, `/admin/reports` and the obscured admin
entry (for example `/_console/your-private-path/reports`) all fall back to
`index.html`. Without this rule a direct visit to an admin deep link returns a
404 from Apache before React Router ever loads.

## 5. Operations and safety notes

- Back up `campaign.db` and the private `uploads/` directory on a schedule. Copy
  the DB only while the app is stopped or use SQLite's backup API.
- Set file permissions so only the cPanel user can read the DB and uploads
  (`chmod 600 campaign.db`, `chmod 700 uploads`).
- Never put `SECRET_KEY`, `AAKASH_SMS_AUTH_TOKEN` or admin passwords in
  `public_html` or frontend source.
- Client submissions never send SMS. Approval never sends SMS. Sending requires
  a separate explicit admin action; ambiguous outcomes stay `unknown` until
  reconciled from provider data.
- In-app notifications work. Email, SMS and push delivery are not configured.
- SQLite is appropriate for a small single-host deployment. For multiple
  workers, high concurrency or large media libraries, move to the Docker Compose
  setup with PostgreSQL/Redis and private object storage.

## 6. Verified locally

The cPanel entry point was exercised with a simulated Passenger request:

```
GET  /api/health                       (SCRIPT_NAME=/api) -> 200
GET  /api/v1/public/services           (SCRIPT_NAME=/api) -> 200
GET  /api/v1/public/services           (SCRIPT_NAME="")   -> 200
POST /api/v1/auth/login                (SCRIPT_NAME=/api) -> 401 for bad credentials
```

See `DEVELOPMENT_PROGRESS.md` for the full test record and remaining gaps.

## 7. Live dashboard updates (polling event feed)

The portal updates request lists, counters and statuses without a manual
refresh. This is implemented as a server-side event feed rather than
WebSockets because the cPanel Python app runs under Passenger/WSGI, which
cannot hold a WebSocket connection.

Backend:

- Every committed request mutation writes `realtime_events` rows in the same
  transaction (see `backend/app/events.py`). Each event has an id, a request
  version and an allowlisted payload — no file paths, notes, tokens or
  recipient lists.
- `GET /api/v1/events/cursor` returns the current head so a newly opened tab
  does not replay history.
- `GET /api/v1/events?after=<id>&limit=<n>` returns only authorized events:
  clients see rows for their own requests, admins/managers see all rows, and
  staff see only work assigned to them.
- A new Alembic revision adds the table and the `service_requests.version`
  column. No existing records are changed or deleted.

Frontend:

- `frontend/src/lib/realtime.ts` runs one authenticated poller for the whole
  app (mounted once in `App.tsx`). On each event it invalidates the React Query
  caches and shows a toast, without reloading the page.
- Polling uses exponential backoff up to 30 seconds, pauses while the tab is
  hidden, and re-reads authoritative data when the tab becomes visible again.
- A 401 from the feed clears the local token and ends the authenticated
  session; route guards redirect to login.
- Admin overview, queue and project views also keep a 15-second safety poll so
  a missed event recovers on its own.

Configuration:

- Optional frontend build variable `VITE_REALTIME_POLL_MS` (default `3000`).
  Set it before `npm run build` to change the poll interval.

Production deployment (after pushing to `main`):

```bash
# One time: locate your checkout and pull the deploy script into it.
find /home/communi -maxdepth 4 -type d -name .git -print
cd PATH_PRINTED_ABOVE
git pull --ff-only origin main

cp scripts/deploy-cpanel.sh /home/communi/deploy-cpanel.sh
chmod +x /home/communi/deploy-cpanel.sh

# Every release:
/home/communi/deploy-cpanel.sh
```

The script finds the checkout automatically, so its folder name does not
matter. If `find` prints nothing, clone the public repo first:

```bash
cd /home/communi && git clone https://github.com/ayushkli86/campaign-services-platform.git csp-source
```

The script pulls the repo, copies the built frontend, copies only the backend
`app/` and `migrations/` source, applies `alembic upgrade head`, and leaves the
live `passenger_wsgi.py`, `.env` and `uploads/` untouched. **Click RESTART in
cPanel → Setup Python App after running it** so Python picks up the new code.

Verification:

```bash
curl -s 'https://communicationportal.top/api/health'
curl -s 'https://communicationportal.top/api/v1/events/cursor' \
  -H "Authorization: Bearer $TOKEN"
```

Limitations: updates arrive within roughly one poll interval rather than
instantly; a very long browser outage is recovered by the visibility refresh
and the safety polls. Multi-worker Redis fan-out is not used on this host.

### In-app task notifications

Every decision an admin or manager makes on a request writes a notification to
the owning client and a live event to both audiences, in the same transaction:

- request status changes (including a dedicated **Work completed** notice when
  a request moves to `finished`)
- assignment, quote, plan (priority/deadline), invoice, payment and refund
- SMS campaign approval, execution, pause, cancellation and reconciliation
- revision requests, deliverable uploads and new project messages

Clients see the notification in **Client → Notifications** and on their
dashboard; a toast also appears in the browser for events received while a tab
is open. Admins see the same live events on queues, projects and the overview.
The actor does not receive a duplicate toast for their own action.
