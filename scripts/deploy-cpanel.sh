#!/usr/bin/env bash
# Guarded cPanel release. No pull, deploy, migration, or restart without explicit opt-in.
set -Eeuo pipefail
umask 077

APP="${APP_DIR:-$HOME/backend}"
WEB="${WEB_DIR:-$HOME/public_html}"
PYTHON="${PYTHON_BIN:-$HOME/virtualenv/backend/3.12/bin/python}"
SOURCE="${SOURCE_DIR:-$(cd "$(dirname "$0")/.." && git rev-parse --show-toplevel 2>/dev/null || pwd)}"

fail() { echo "ERROR: $*" >&2; exit 1; }
log() { printf '[deploy] %s\n' "$*"; }

# --- Pre-flight: runs BEFORE any secret is requested --------------------------
# Never trust launcher state. The only database URL this release uses is the one
# built below from the hidden password prompt (127.0.0.1:5432).
if [[ -n "${DATABASE_URL:-}" ]]; then
  log "Ignoring DATABASE_URL inherited from the calling shell or launcher."
  unset DATABASE_URL
fi
for legacy in deploy-production.sh run-cpanel-deploy.py; do
  [[ ! -e "$SOURCE/$legacy" ]] || log "WARNING: legacy launcher found at $SOURCE/$legacy. Do not run it; scripts/deploy-cpanel.sh is the only supported entry point."
done
[[ -x "$PYTHON" ]] || fail "cPanel Python executable not found: $PYTHON."
[[ -d "$APP" && -d "$WEB" ]] || fail "Expected cPanel app root ($APP) and document root ($WEB) must exist."
[[ -d "$SOURCE/.git" ]] || fail "SOURCE_DIR must point to a Git checkout."
[[ "$(git -C "$SOURCE" branch --show-current)" == "main" ]] || fail "Deploy only from the reviewed main branch."
if [[ -n "$(git -C "$SOURCE" status --porcelain)" ]]; then
  echo "Uncommitted or untracked files in $SOURCE (names only):" >&2
  git -C "$SOURCE" status --short >&2
  fail "Git checkout is not clean. Commit, stash or remove these files (including any legacy launchers) first."
fi
[[ -s "$SOURCE/frontend/dist/index.html" && -d "$SOURCE/frontend/dist/assets" ]] || fail "Build and commit frontend/dist before deployment."

# One authoritative production entry point: do not inherit DATABASE_URL from
# a shell, wrapper, or stale .env file. Build it from the hidden password prompt.
if [[ -z "${DATABASE_BACKUP_FILE:-}" ]]; then
  # Newest dump wins; the 24-hour freshness check below still applies.
  DATABASE_BACKUP_FILE="$(ls -1t "$HOME"/private-backups/*.dump 2>/dev/null | head -n 1 || true)"
fi
[[ -n "$DATABASE_BACKUP_FILE" && -s "$DATABASE_BACKUP_FILE" ]] || fail "No PostgreSQL backup found. Put a fresh .dump in $HOME/private-backups or set DATABASE_BACKUP_FILE."
log "Using backup: $DATABASE_BACKUP_FILE"

read -r -p "Confirm this PostgreSQL backup is restorable? Type YES: " BACKUP_CONFIRM
[[ "$BACKUP_CONFIRM" == "YES" ]] || fail "Backup confirmation cancelled."

read -r -s -p "PostgreSQL password for communi_csp_prod: " DEPLOY_DB_PASSWORD
printf '\n'
[[ -n "$DEPLOY_DB_PASSWORD" ]] || fail "PostgreSQL password cannot be empty."
export DEPLOY_DB_PASSWORD
DATABASE_URL="$("$PYTHON" - <<'PYURL'
import os
from sqlalchemy.engine import URL
url = URL.create(
    "postgresql+psycopg",
    username="communi_csp_prod",
    password=os.environ["DEPLOY_DB_PASSWORD"],
    host="127.0.0.1",
    port=5432,
    database="communi_campaignapp",
)
print(url.render_as_string(hide_password=False))
PYURL
)"
unset DEPLOY_DB_PASSWORD
export DATABASE_URL

export APP_ENV=production
export AUTO_CREATE_TABLES=0
export DEV_AUTH_TOKENS=0
export RATE_LIMIT_ENABLED=1
export APP_ROOT_PATH=/api

"$PYTHON" - <<'PYDB'
import os
from sqlalchemy import create_engine, text
engine = create_engine(os.environ["DATABASE_URL"], connect_args={"connect_timeout": 8})
try:
    with engine.connect() as connection:
        print("PostgreSQL preflight: SUCCESS")
        print("Connected database/user:", *connection.execute(
            text("SELECT current_database(), current_user")
        ).one())
finally:
    engine.dispose()
PYDB

read -r -p "Type DEPLOY to publish code and run Alembic migrations: " DEPLOY_CONFIRM
[[ "$DEPLOY_CONFIRM" == "DEPLOY" ]] || fail "Deployment cancelled."
[[ "$DATABASE_BACKUP_FILE" != "$WEB/"* ]] || fail "Keep database backups outside public_html."
[[ -d "$APP" && -d "$WEB" ]] || fail "Expected cPanel app root ($APP) and document root ($WEB) must exist."
[[ -d "$APP/app" && -d "$APP/migrations" ]] || fail "Existing backend app/ and migrations/ directories are required for a guarded replacement."
[[ -s "$APP/passenger_wsgi.py" ]] || fail "Passenger startup file is missing from $APP."
[[ -s "$APP/alembic.ini" ]] || fail "alembic.ini is missing from $APP."
[[ -s "$APP/requirements.txt" ]] || fail "requirements.txt is missing from $APP."
[[ -x "$PYTHON" ]] || fail "cPanel Python executable not found: $PYTHON."
[[ -d "$SOURCE/.git" ]] || fail "SOURCE_DIR must point to a Git checkout."
DIST="$SOURCE/frontend/dist"
[[ -s "$DIST/index.html" && -d "$DIST/assets" ]] || fail "Build frontend/dist before deployment."
[[ -s "$DIST/brand-mark.svg" ]] || fail "Built brand-mark.svg is missing."
[[ -s "$DIST/tech-hero.jpg" ]] || fail "Built tech-hero.jpg is missing."
[[ -s "$DIST/.htaccess" ]] || fail "Built .htaccess is missing."

# Accept a readable pg_dump custom archive or plain SQL dump.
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
[[ -z "$(git status --porcelain)" ]] || fail "Git checkout has uncommitted changes."
git diff --check
RELEASE_COMMIT="$(git rev-parse HEAD)"
log "Preparing release $RELEASE_COMMIT"

STAGE="$APP/.deploy-stage-$$"
BACKUP_ROOT="$APP/.release-backups"
RELEASE_ID="$(date +%Y%m%d%H%M%S)-$$"
BACKUP="$BACKUP_ROOT/backend-$RELEASE_ID"
WEB_BACKUP="$BACKUP_ROOT/frontend-$RELEASE_ID"
BACKUP_READY=0
APP_INSTALLED=0
MIGRATIONS_INSTALLED=0
RELEASE_FILES_INSTALLED=0
MIGRATION_ATTEMPTED=0
FRONTEND_PUBLISH_STARTED=0

rollback_code() {
  status=$?
  trap - EXIT ERR
  if [[ "$status" -ne 0 ]]; then
    echo "Release command failed (exit $status)." >&2

    # Once Alembic has been invoked, its transaction/migration state must be
    # inspected. Never put old application code back automatically.
    if [[ "$MIGRATION_ATTEMPTED" -eq 0 && "$BACKUP_READY" -eq 1 ]]; then
      echo "Migration was not started; restoring previous backend files." >&2
      [[ "$APP_INSTALLED" -eq 0 ]] || rm -rf "$APP/app"
      [[ "$MIGRATIONS_INSTALLED" -eq 0 ]] || rm -rf "$APP/migrations"
      [[ ! -d "$BACKUP/app" ]] || mv "$BACKUP/app" "$APP/app"
      [[ ! -d "$BACKUP/migrations" ]] || mv "$BACKUP/migrations" "$APP/migrations"
      if [[ "$RELEASE_FILES_INSTALLED" -eq 1 ]]; then
        cp -p "$BACKUP/passenger_wsgi.py" "$APP/passenger_wsgi.py"
        cp -p "$BACKUP/alembic.ini" "$APP/alembic.ini"
        cp -p "$BACKUP/requirements.txt" "$APP/requirements.txt"
      fi
    elif [[ "$MIGRATION_ATTEMPTED" -eq 1 ]]; then
      echo "Alembic was invoked. Backend source was deliberately left in place." >&2
      echo "Inspect 'alembic current' and PostgreSQL migration state before any restart or rollback." >&2
    fi

    if [[ "$FRONTEND_PUBLISH_STARTED" -eq 1 ]]; then
      echo "Frontend publish was interrupted; restoring the previous public entry files." >&2
      for file in index.html .htaccess brand-mark.svg tech-hero.jpg; do
        if [[ -f "$WEB_BACKUP/$file" ]]; then
          cp -p "$WEB_BACKUP/$file" "$WEB/.$file.rollback"
          mv -f "$WEB/.$file.rollback" "$WEB/$file"
        else
          rm -f "$WEB/$file"
        fi
      done
      rm -f "$WEB/.index.html.new" "$WEB/.htaccess.new"
      echo "Previously published hashed assets were retained; only additive new assets may remain." >&2
    fi
    echo "Retained release backups: $BACKUP_ROOT" >&2
  fi
  [[ ! -d "$STAGE" ]] || rm -rf "$STAGE"
  exit "$status"
}
trap rollback_code EXIT

mkdir -p "$STAGE" "$BACKUP" "$WEB_BACKUP"
chmod 700 "$BACKUP_ROOT" "$BACKUP" "$WEB_BACKUP"

# Stage and validate the complete backend release before touching live files.
cp -a "$SOURCE/backend/app" "$STAGE/app"
cp -a "$SOURCE/backend/migrations" "$STAGE/migrations"
cp -p "$SOURCE/backend/passenger_wsgi.py" "$STAGE/passenger_wsgi.py"
cp -p "$SOURCE/backend/alembic.ini" "$STAGE/alembic.ini"
cp -p "$SOURCE/backend/requirements.txt" "$STAGE/requirements.txt"
[[ -s "$STAGE/app/main.py" && -s "$STAGE/migrations/env.py" \
  && -s "$STAGE/passenger_wsgi.py" && -s "$STAGE/alembic.ini" \
  && -s "$STAGE/requirements.txt" ]] || fail "Staged backend release files are incomplete."

# Create a merged .htaccess candidate. The managed block is replaced in place;
# all host-specific directives outside it (including Passenger rules) survive.
"$PYTHON" - "$DIST/.htaccess" "$WEB/.htaccess" "$STAGE/htaccess.merged" <<'PY'
from pathlib import Path
import sys

candidate_path, live_path, output_path = map(Path, sys.argv[1:])
begin = "# BEGIN CAMPAIGN PLATFORM MANAGED RULES"
end = "# END CAMPAIGN PLATFORM MANAGED RULES"
candidate = candidate_path.read_text()
if candidate.count(begin) != 1 or candidate.count(end) != 1:
    raise SystemExit("Built .htaccess must contain exactly one managed-rule marker pair.")
if candidate.index(begin) > candidate.index(end):
    raise SystemExit("Built .htaccess managed-rule markers are out of order.")
managed = candidate[candidate.index(begin):candidate.index(end) + len(end)].strip()
if live_path.exists():
    live = live_path.read_text()
else:
    live = ""
if live.count(begin) > 1 or live.count(end) > 1:
    raise SystemExit("Existing .htaccess has duplicate managed-rule markers; refusing unsafe merge.")
if live.count(begin) != live.count(end):
    raise SystemExit("Existing .htaccess has an unmatched managed-rule marker; refusing unsafe merge.")
if begin in live:
    left, remainder = live.split(begin, 1)
    _, right = remainder.split(end, 1)
    merged = left.rstrip() + "\n\n" + managed + right
else:
    merged = live.rstrip()
    if merged:
        merged += "\n\n"
    merged += managed + "\n"
Path(output_path).write_text(merged)
PY
[[ -s "$STAGE/htaccess.merged" ]] || fail "Merged .htaccess candidate is empty."

# Back up the existing app files and install the staged backend release.
BACKUP_READY=1
[[ ! -d "$APP/app" ]] || mv "$APP/app" "$BACKUP/app"
[[ ! -d "$APP/migrations" ]] || mv "$APP/migrations" "$BACKUP/migrations"
mv "$STAGE/app" "$APP/app"
APP_INSTALLED=1
mv "$STAGE/migrations" "$APP/migrations"
MIGRATIONS_INSTALLED=1

cp -p "$APP/passenger_wsgi.py" "$BACKUP/passenger_wsgi.py"
cp -p "$APP/alembic.ini" "$BACKUP/alembic.ini"
cp -p "$APP/requirements.txt" "$BACKUP/requirements.txt"
RELEASE_FILES_INSTALLED=1
cp -p "$STAGE/passenger_wsgi.py" "$APP/passenger_wsgi.py"
cp -p "$STAGE/alembic.ini" "$APP/alembic.ini"
cp -p "$STAGE/requirements.txt" "$APP/requirements.txt"

# Import must be side-effect-free; verify the real application engine before migrations.
cd "$APP"
# Pass the verified URL explicitly to every Python child. Do not rely only on
# inherited shell state or the working-directory-relative .env lookup.
DATABASE_URL="$DATABASE_URL" "$PYTHON" -c 'from app.config import settings; from app.main import app; assert app; print("Application import: SUCCESS")'
DATABASE_URL="$DATABASE_URL" "$PYTHON" - <<'PYDEPLOY'
import os
from sqlalchemy import text
from sqlalchemy.engine import make_url
from app.config import settings
from app.db import engine

expected = make_url(os.environ["DATABASE_URL"])
actual = make_url(settings.database_url)
safe_target = lambda url: (url.host, url.port, url.database, url.username)
print("Verified deployment DB target:", *safe_target(expected))
print("Application DB target:", *safe_target(actual))
if actual != expected:
    raise SystemExit(
        "Application DATABASE_URL does not match the verified deployment URL; "
        "refusing to migrate. Check Pydantic settings/environment loading."
    )
try:
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    print("Application database preflight: SUCCESS")
finally:
    engine.dispose()
PYDEPLOY

# From this point onward, never auto-restore old backend code: migration state
# may have changed even when Alembic exits with an error.
MIGRATION_ATTEMPTED=1
DATABASE_URL="$DATABASE_URL" "$PYTHON" -m alembic upgrade head
log "Alembic upgrade completed."

# Back up existing public files outside public_html before publishing.
for file in index.html .htaccess brand-mark.svg tech-hero.jpg; do
  if [[ -f "$WEB/$file" ]]; then
    cp -p "$WEB/$file" "$WEB_BACKUP/$file"
  fi
done
FRONTEND_PUBLISH_STARTED=1
mkdir -p "$WEB/assets"
cp -a "$DIST/assets/." "$WEB/assets/"
cp -p "$DIST/brand-mark.svg" "$WEB/brand-mark.svg"
cp -p "$DIST/tech-hero.jpg" "$WEB/tech-hero.jpg"
cp -p "$STAGE/htaccess.merged" "$WEB/.htaccess.new"
mv -f "$WEB/.htaccess.new" "$WEB/.htaccess"

# Publish the SPA entry point last so it never references assets not yet copied.
cp -p "$DIST/index.html" "$WEB/.index.html.new"
mv -f "$WEB/.index.html.new" "$WEB/index.html"

trap - EXIT ERR
rm -rf "$STAGE"
log "Release files and PostgreSQL migrations applied."
log "Commit: $RELEASE_COMMIT"
log "Backend backup: $BACKUP"
log "Frontend backup (outside public_html): $WEB_BACKUP"
log "Database backup file: $DATABASE_BACKUP_FILE"
log "Review /api/health, /api/ready, public services, and role-based workflows."
log "Restart the cPanel Python app manually only after reviewing the release."
log "Do not delete backups until health checks and workflow verification pass."
