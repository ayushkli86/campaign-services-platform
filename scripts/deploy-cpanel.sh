#!/bin/bash
# Guarded cPanel release. Never pulls, deploys, or migrates unless the operator
# explicitly opts in and supplies a recently verified PostgreSQL backup.
set -Eeuo pipefail

APP="${APP_DIR:-$HOME/campaign_backend}"
WEB="${WEB_DIR:-$HOME/public_html}"
PYTHON="${PYTHON_BIN:-$HOME/virtualenv/campaign_backend/3.12/bin/python}"
SOURCE="${SOURCE_DIR:-$(cd "$(dirname "$0")" && git rev-parse --show-toplevel 2>/dev/null || pwd)}"

fail() { echo "ERROR: $*" >&2; exit 1; }

[[ "${ALLOW_PRODUCTION_DEPLOY:-}" == "YES" ]] || fail "Set ALLOW_PRODUCTION_DEPLOY=YES only after reviewing this release."
[[ "${DATABASE_BACKUP_VERIFIED:-}" == "YES" ]] || fail "Set DATABASE_BACKUP_VERIFIED=YES only after verifying a restorable PostgreSQL backup."
[[ -n "${DATABASE_BACKUP_FILE:-}" && -s "$DATABASE_BACKUP_FILE" ]] || fail "DATABASE_BACKUP_FILE must point to a non-empty PostgreSQL backup."
[[ -n "${DATABASE_URL:-}" ]] || fail "DATABASE_URL must be exported in this shell."
case "$DATABASE_URL" in
  postgresql://*|postgresql+psycopg://*) ;;
  *) fail "Production DATABASE_URL must use PostgreSQL. SQLite is not accepted by this release script." ;;
esac
[[ "${APP_ENV:-}" == "production" ]] || fail "APP_ENV must be production."
[[ "${AUTO_CREATE_TABLES:-1}" == "0" ]] || fail "AUTO_CREATE_TABLES must be 0."
[[ "${DEV_AUTH_TOKENS:-1}" == "0" ]] || fail "DEV_AUTH_TOKENS must be 0."
[[ "${RATE_LIMIT_ENABLED:-0}" == "1" ]] || fail "RATE_LIMIT_ENABLED must be 1."
[[ "${APP_ROOT_PATH:-}" == "/api" ]] || fail "APP_ROOT_PATH must be /api to match the cPanel application mount."
[[ "${DATABASE_BACKUP_FILE}" != "$WEB/"* ]] || fail "Keep database backups outside public_html."
[[ -d "$APP" && -d "$WEB" ]] || fail "Expected cPanel app root ($APP) and document root ($WEB) must exist."
[[ -s "$APP/passenger_wsgi.py" ]] || fail "Passenger startup file is missing from the cPanel app root."
[[ -s "$APP/alembic.ini" ]] || fail "alembic.ini is missing from the cPanel app root."
[[ -s "$APP/requirements.txt" ]] || fail "requirements.txt is missing from the cPanel app root."
[[ -x "$PYTHON" ]] || fail "cPanel Python executable not found: $PYTHON"
[[ -d "$SOURCE/.git" ]] || fail "SOURCE_DIR must point to a Git checkout."
[[ -s "$SOURCE/frontend/dist/index.html" && -d "$SOURCE/frontend/dist/assets" ]] || fail "Build frontend/dist before deployment."

# Accept pg_dump custom format or plain SQL without printing backup contents.
if command -v pg_restore >/dev/null 2>&1 && pg_restore --list "$DATABASE_BACKUP_FILE" >/dev/null 2>&1; then
  :
elif grep -aq "PostgreSQL database dump" "$DATABASE_BACKUP_FILE"; then
  :
else
  fail "Backup format could not be verified as a PostgreSQL pg_dump archive."
fi
find "$DATABASE_BACKUP_FILE" -maxdepth 0 -mmin -1440 -print -quit | grep -q . || fail "Backup must be less than 24 hours old."

cd "$SOURCE"
[[ "$(git branch --show-current)" == "main" ]] || fail "Deploy only from the reviewed main branch."
[[ -z "$(git status --porcelain)" ]] || fail "Git checkout has uncommitted changes. Commit and review the release first."
git diff --check

DIST="$SOURCE/frontend/dist"
STAGE="$APP/.deploy-stage-$$"
BACKUP="$APP/.deploy-backup-$(date +%Y%m%d%H%M%S)"
WEB_BACKUP="$WEB/.release-backup-$(date +%Y%m%d%H%M%S)"
BACKUP_READY=0
APP_INSTALLED=0
MIGRATIONS_INSTALLED=0
WEB_INDEX_BACKED_UP=0
WEB_INDEX_PUBLISHED=0
RELEASE_FILES_BACKED_UP=0
RELEASE_FILES_INSTALLED=0

rollback_code() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    echo "Release failed. Restoring previous files where available." >&2
    if [[ "$WEB_INDEX_PUBLISHED" -eq 1 && "$WEB_INDEX_BACKED_UP" -eq 1 ]]; then
      cp -p "$WEB_BACKUP/index.html" "$WEB/.index.html.rollback"
      mv -f "$WEB/.index.html.rollback" "$WEB/index.html"
    fi
    if [[ "$BACKUP_READY" -eq 1 ]]; then
      [[ "$APP_INSTALLED" -eq 0 ]] || rm -rf "$APP/app"
      [[ "$MIGRATIONS_INSTALLED" -eq 0 ]] || rm -rf "$APP/migrations"
      [[ ! -d "$BACKUP/app" ]] || mv "$BACKUP/app" "$APP/app"
      [[ ! -d "$BACKUP/migrations" ]] || mv "$BACKUP/migrations" "$APP/migrations"
      if [[ "$RELEASE_FILES_INSTALLED" -eq 1 && "$RELEASE_FILES_BACKED_UP" -eq 1 ]]; then
        cp -p "$BACKUP/passenger_wsgi.py" "$APP/passenger_wsgi.py"
        cp -p "$BACKUP/alembic.ini" "$APP/alembic.ini"
        cp -p "$BACKUP/requirements.txt" "$APP/requirements.txt"
      fi
      echo "Previous backend source and Passenger release files restored. Check PostgreSQL migration state before restarting." >&2
    fi
  fi
  rm -rf "$STAGE"
  exit "$status"
}
trap rollback_code ERR

mkdir -p "$STAGE" "$BACKUP" "$WEB_BACKUP"
cp -a "$SOURCE/backend/app" "$STAGE/app"
cp -a "$SOURCE/backend/migrations" "$STAGE/migrations"
cp -p "$SOURCE/backend/passenger_wsgi.py" "$STAGE/passenger_wsgi.py"
cp -p "$SOURCE/backend/alembic.ini" "$STAGE/alembic.ini"
cp -p "$SOURCE/backend/requirements.txt" "$STAGE/requirements.txt"
[[ -s "$STAGE/app/main.py" && -s "$STAGE/migrations/env.py" \
  && -s "$STAGE/passenger_wsgi.py" && -s "$STAGE/alembic.ini" \
  && -s "$STAGE/requirements.txt" ]] || fail "Staged backend release files are incomplete."

# Preserve the previous source before replacing it.
BACKUP_READY=1
[[ ! -d "$APP/app" ]] || mv "$APP/app" "$BACKUP/app"
[[ ! -d "$APP/migrations" ]] || mv "$APP/migrations" "$BACKUP/migrations"
mv "$STAGE/app" "$APP/app"
APP_INSTALLED=1
mv "$STAGE/migrations" "$APP/migrations"
MIGRATIONS_INSTALLED=1

# Keep Passenger startup and Alembic metadata in sync with the deployed app.
cp -p "$APP/passenger_wsgi.py" "$BACKUP/passenger_wsgi.py"
cp -p "$APP/alembic.ini" "$BACKUP/alembic.ini"
cp -p "$APP/requirements.txt" "$BACKUP/requirements.txt"
RELEASE_FILES_BACKED_UP=1
RELEASE_FILES_INSTALLED=1
cp -p "$STAGE/passenger_wsgi.py" "$APP/passenger_wsgi.py"
cp -p "$STAGE/alembic.ini" "$APP/alembic.ini"
cp -p "$STAGE/requirements.txt" "$APP/requirements.txt"

# Preserve the SPA entry point for rollback; old hashed assets remain in place.
if [[ -f "$WEB/index.html" ]]; then
  cp -p "$WEB/index.html" "$WEB_BACKUP/index.html"
  WEB_INDEX_BACKED_UP=1
fi

cd "$APP"
# Fail before migration if the new app cannot import in the cPanel virtualenv.
"$PYTHON" -c 'from app.config import settings; from app.main import app; assert app'
"$PYTHON" -m alembic upgrade head

# Publish hashed assets first, then atomically switch the SPA entry point.
mkdir -p "$WEB/assets"
cp -a "$DIST/assets/." "$WEB/assets/"
cp "$DIST/index.html" "$WEB/.index.html.new"
mv -f "$WEB/.index.html.new" "$WEB/index.html"
WEB_INDEX_PUBLISHED=1

trap - ERR
rm -rf "$STAGE"
echo "Release files and PostgreSQL migrations applied."
echo "Database backup verified: $DATABASE_BACKUP_FILE"
echo "Backend source backup: $BACKUP"
echo "Frontend rollback copy: $WEB_BACKUP"
echo "Review /api/health and core workflows, then restart the Python app in cPanel manually."
echo "Do not delete backups until the release has been verified."