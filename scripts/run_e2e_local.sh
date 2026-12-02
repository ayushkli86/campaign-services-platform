#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
API_PORT="${E2E_API_PORT:-8001}"
FRONTEND_PORT="${E2E_FRONTEND_PORT:-5174}"
ADMIN_EMAIL="e2e-admin@example.com"
ADMIN_PASSWORD="E2E-Only-Admin-Password-2026!"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/campaign-services-e2e.XXXXXX")"
API_PID=""
FRONTEND_PID=""

stop_service() {
  local pid="$1"
  pkill -TERM -P "$pid" 2>/dev/null || true
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}

cleanup() {
  status=$?
  trap - EXIT
  if [[ -n "$FRONTEND_PID" ]]; then stop_service "$FRONTEND_PID"; fi
  if [[ -n "$API_PID" ]]; then stop_service "$API_PID"; fi
  if [[ "$status" -eq 0 ]]; then
    rm -rf -- "$TMP_DIR"
  else
    echo "E2E failed; isolated logs and test database retained at: $TMP_DIR" >&2
    [[ -f "$TMP_DIR/backend.log" ]] && tail -n 40 "$TMP_DIR/backend.log" >&2 || true
    [[ -f "$TMP_DIR/frontend.log" ]] && tail -n 20 "$TMP_DIR/frontend.log" >&2 || true
  fi
  exit "$status"
}
trap cleanup EXIT

for port in "$API_PORT" "$FRONTEND_PORT"; do
  if ! python3 - "$port" <<'PY'
import socket, sys
sock = socket.socket()
try:
    sock.bind(("127.0.0.1", int(sys.argv[1])))
except OSError:
    raise SystemExit(1)
finally:
    sock.close()
PY
  then
    echo "Port $port is already in use. Set E2E_API_PORT/E2E_FRONTEND_PORT to unused ports." >&2
    exit 1
  fi
done

python3 - <<'PY'
import pytest, playwright, uvicorn  # noqa: F401
PY

E2E_DEPS_PATH="${E2E_DEPS_PATH:-/tmp/campaign-test-deps}"
if [[ -d "$E2E_DEPS_PATH" ]]; then
  export PYTHONPATH="$E2E_DEPS_PATH:$ROOT/backend:$ROOT/e2e${PYTHONPATH:+:$PYTHONPATH}"
else
  export PYTHONPATH="$ROOT/backend:$ROOT/e2e${PYTHONPATH:+:$PYTHONPATH}"
fi

export APP_ENV=development
export DATABASE_URL="sqlite:///$TMP_DIR/app.sqlite3"
export SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
export ADMIN_EMAIL="$ADMIN_EMAIL"
export ADMIN_PASSWORD="$ADMIN_PASSWORD"
export CORS_ORIGINS="http://localhost:$FRONTEND_PORT"
export DEV_AUTH_TOKENS=true
export AUTO_CREATE_TABLES=0
export RATE_LIMIT_ENABLED=false
export UPLOAD_DIR="$TMP_DIR/uploads"

(
  cd "$ROOT/backend"
  python3 -m alembic upgrade head
  python3 -m app.seed_admin
  exec python3 -m uvicorn app.main:app --host 127.0.0.1 --port "$API_PORT"
) >"$TMP_DIR/backend.log" 2>&1 &
API_PID=$!

for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$API_PORT/health" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$API_PID" 2>/dev/null; then echo "Backend failed to start." >&2; exit 1; fi
  sleep 1
done
curl -fsS "http://127.0.0.1:$API_PORT/health" >/dev/null || { echo "Backend health check timed out." >&2; exit 1; }

(
  cd "$ROOT/frontend"
  VITE_API_URL="http://localhost:$API_PORT/api/v1" exec ./node_modules/.bin/vite --host 127.0.0.1 --port "$FRONTEND_PORT" --strictPort
) >"$TMP_DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!

for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$FRONTEND_PORT/" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then echo "Frontend failed to start." >&2; exit 1; fi
  sleep 1
done
curl -fsS "http://127.0.0.1:$FRONTEND_PORT/" >/dev/null || { echo "Frontend health check timed out." >&2; exit 1; }

export E2E_BASE_URL="http://localhost:$FRONTEND_PORT"
export E2E_API_URL="http://localhost:$API_PORT/api/v1"
export E2E_ADMIN_EMAIL="$ADMIN_EMAIL"
export E2E_ADMIN_PASSWORD="$ADMIN_PASSWORD"
export E2E_CLEANUP=0
[[ ! -x /usr/bin/chromium ]] || export PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium

cd "$ROOT"
python3 -m pytest -q -p no:cacheprovider "${E2E_TEST_PATH:-e2e}"
