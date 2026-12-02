#!/usr/bin/env bash
# Build uploadable cPanel artifacts without deploying or changing a live site.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
OUT_DIR="${CPANEL_PACKAGE_DIR:-$ROOT/artifacts/cpanel}"
STAMP="$(date +%Y%m%d-%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() { echo "ERROR: $*" >&2; exit 1; }

command -v tar >/dev/null 2>&1 || fail "tar is required."
[[ -s "$BACKEND/passenger_wsgi.py" ]] || fail "Missing backend/passenger_wsgi.py."
[[ -s "$BACKEND/alembic.ini" ]] || fail "Missing backend/alembic.ini."
[[ -s "$BACKEND/requirements.txt" ]] || fail "Missing backend/requirements.txt."
[[ -s "$BACKEND/migrations/env.py" ]] || fail "Missing Alembic migrations."
[[ -s "$FRONTEND/dist/index.html" && -d "$FRONTEND/dist/assets" ]] || fail "Build the frontend first: cd frontend && npm ci && npm run build."

mkdir -p "$OUT_DIR" "$WORK/backend" "$WORK/public_html"
cp -a "$BACKEND/app" "$WORK/backend/app"
cp -a "$BACKEND/migrations" "$WORK/backend/migrations"
cp -p "$BACKEND/passenger_wsgi.py" "$BACKEND/alembic.ini" "$BACKEND/requirements.txt" "$WORK/backend/"
cp -a "$FRONTEND/dist/." "$WORK/public_html/"

# Include SPA fallback rules but never overwrite an existing cPanel .htaccess.
if [[ -s "$FRONTEND/public/.htaccess" ]]; then
  cp -p "$FRONTEND/public/.htaccess" "$WORK/public_html/.htaccess"
fi

# Keep runtime caches and compiled local bytecode out of the upload bundle.
find "$WORK" -type d -name __pycache__ -prune -exec rm -rf {} +
find "$WORK" -type f -name '*.py[co]' -delete

cat > "$WORK/CPANEL-INSTALL.txt" <<'EOF'
CAMPAIGN SERVICES PLATFORM — CPANEL RELEASE PACKAGE

This package is an upload bundle only. It contains no secrets, database backup,
local databases, Git metadata, node_modules, Python virtualenv, or bytecode.

1. In cPanel Setup Python App, create an application using Python 3.11 or 3.12.
   Application URL: /api
   Application root: a private path such as /home/ACCOUNT/campaign_backend
   Startup file: passenger_wsgi.py
   Entry point: application

2. Upload the CONTENTS of backend/ into the Python application root.
   Keep this directory outside public_html.
   Create a private uploads directory outside public_html and grant access only
   to the cPanel account. Set UPLOAD_DIR to its absolute path.

3. In the cPanel Python App environment, configure APP_ENV=production,
   APP_ROOT_PATH=/api, a unique SECRET_KEY (32+ characters), PostgreSQL
   DATABASE_URL, AUTO_CREATE_TABLES=0, DEV_AUTH_TOKENS=0,
   RATE_LIMIT_ENABLED=1, exact HTTPS CORS_ORIGINS, private UPLOAD_DIR,
   unique ADMIN_EMAIL and ADMIN_PASSWORD (16+ characters).
   Never place credentials in public_html or source files.

4. Activate the virtualenv shown by cPanel and install requirements:
   pip install -r /home/ACCOUNT/campaign_backend/requirements.txt

5. Before migration, take a PostgreSQL backup and verify that it is restorable.
   Test restoration into a separate staging database first.
   For every release from a Git checkout, run scripts/deploy-cpanel.sh. It builds
   the verified DATABASE_URL (127.0.0.1:5432) from a hidden password prompt and
   runs Alembic itself. Do not export DATABASE_URL manually and do not use any
   older deploy launcher (deploy-production.sh, run-cpanel-deploy.py).
   For the very first manual install only, set the production variables in the
   shell and run from the application root:
   python -m alembic heads
   python -m alembic upgrade head
   python -m alembic current
   Then create the first administrator from the same configured environment:
   python -m app.seed_admin
   This command refuses to create tables and is safe to run again.

6. Upload the CONTENTS of public_html/ into the domain's document root.
   Merge .htaccess rules with any existing cPanel/Passenger rules; do not
   overwrite existing provider directives. Keep /api excluded from SPA rewrites.
   Preserve the .well-known path so cPanel SSL certificate validation works.

7. Restart the Python application from Setup Python App only after reviewing
   migration output. Verify /api/health, /api/ready and /api/v1/public/services.
   Then test admin, staff and client permissions, file upload/download, and
   browser deep links.

Do not use this package to deploy directly to production before PostgreSQL
staging, backup restoration, Passenger routing and private upload permissions
have been verified. Configure SMTP/SMS only when provider credentials and
sender permissions are approved.
EOF

tar -czf "$OUT_DIR/campaign-backend-$STAMP.tar.gz" -C "$WORK" backend
tar -czf "$OUT_DIR/campaign-public-html-$STAMP.tar.gz" -C "$WORK" public_html
cp -p "$WORK/CPANEL-INSTALL.txt" "$OUT_DIR/CPANEL-INSTALL-$STAMP.txt"
(
  cd "$OUT_DIR"
  sha256sum "campaign-backend-$STAMP.tar.gz" "campaign-public-html-$STAMP.tar.gz" "CPANEL-INSTALL-$STAMP.txt" > "SHA256SUMS-$STAMP.txt"
)
printf 'Created cPanel upload artifacts in %s\n' "$OUT_DIR"
printf '  campaign-backend-%s.tar.gz\n  campaign-public-html-%s.tar.gz\n  CPANEL-INSTALL-%s.txt\n  SHA256SUMS-%s.txt\n' "$STAMP" "$STAMP" "$STAMP" "$STAMP"
