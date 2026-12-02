# Browser end-to-end tests

These tests exercise the running Docker stack with a real browser. They cover
hidden admin routing, the Workflows board, operator redirects, client submission
confirmation, and every public/client/admin page for browser or API errors.

## Run against Docker Compose

```bash
docker compose up --build -d
./scripts/run_e2e.sh
```

## Run locally without Docker

With backend and frontend dependencies already installed, run:

```bash
./scripts/run_e2e_local.sh
```

The local runner creates a disposable SQLite database and upload directory, seeds a temporary administrator, starts FastAPI and Vite on ports 8001 and 5174, runs Chromium tests, then stops both servers and removes the temporary data. It does not read or modify the project's normal database or production environment. Override occupied ports with `E2E_API_PORT` and `E2E_FRONTEND_PORT`. Set `E2E_TEST_PATH` to a single test file or test selector to run a focused browser test while debugging.

Install the Python dependencies once:

```bash
python3 -m pip install -r e2e/requirements.txt
python3 -m playwright install chromium  # only if no system Chromium is available
```

The runner uses `/usr/bin/chromium` when present. Set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` to override it.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://localhost:5173` | Frontend URL |
| `E2E_API_URL` | `http://localhost:8000/api/v1` | API URL |
| `E2E_HIDDEN_ADMIN_PATH` | `VITE_ADMIN_PATH` or `/_console/ops-desk` | Hidden admin base compiled into the frontend |
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | `.env` values | Administrator login |
| `E2E_CLIENT_EMAIL` / `E2E_CLIENT_PASSWORD` | generated registration | Reuse a pre-provisioned client instead of registering one |
| `E2E_CLEANUP` | `1` | Delete temporary client accounts after tests |
| `E2E_DB_SERVICE` / `E2E_DB_USER` / `E2E_DB_NAME` | `db` / `campaign` / `campaign` | Docker Compose database connection used for cleanup |

Temporary accounts are removed through the Compose database service after each
test. Set `E2E_CLEANUP=0` only when reusing a pre-provisioned account.

The suite registers and logs in several accounts in a short window, so the
local test backend should set `RATE_LIMIT_ENABLED=false` in `.env`. Keep the
limiter enabled in deployed environments; do not weaken the production rule to
accommodate tests.
