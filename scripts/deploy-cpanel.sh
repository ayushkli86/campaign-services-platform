#!/bin/bash
# cPanel deployment: frontend assets + backend Python source + migrations.
# Run from the cPanel Terminal. Node, npm and rsync are not required.
#
# The live passenger_wsgi.py, .env and uploads/ are deliberately never copied:
# the shared-hosting WSGI bridge is maintained on the server, and those files
# contain deployment-specific credentials and user data.
set -e

APP=/home/communi/backend
WEB=/home/communi/public_html

# Find the checkout regardless of its folder name (old guides used csp-source).
SOURCE=/home/communi/csp-source
if [ ! -d "$SOURCE/.git" ]; then
  SOURCE=$(find /home/communi -maxdepth 4 -type d -name .git -print -quit 2>/dev/null | xargs -r dirname)
fi
if [ -z "$SOURCE" ] || [ ! -d "$SOURCE/.git" ]; then
  echo "ERROR: no git checkout found under /home/communi. Clone the repo first." >&2
  exit 1
fi
echo "Using checkout: $SOURCE"

cd "$SOURCE"
git pull --ff-only origin main

# Frontend: copy the committed build output, preserving .htaccess and /api.
rm -rf "$SOURCE/csp-dist-tmp"
cp -r frontend/dist "$SOURCE/csp-dist-tmp"
rm -f "$WEB/index.html"
rm -rf "$WEB/assets"
cp -r "$SOURCE/csp-dist-tmp/index.html" "$WEB/"
cp -r "$SOURCE/csp-dist-tmp/assets" "$WEB/"

# Backend: sync only source and migrations; keep the live WSGI bridge intact.
rm -rf "$APP/app" "$APP/migrations"
cp -r backend/app "$APP/app"
cp -r backend/migrations "$APP/migrations"

# Apply schema changes before the app is restarted.
cd "$APP"
/home/communi/virtualenv/backend/3.12/bin/python -m alembic upgrade head

echo "Deployed $(date). In cPanel -> Setup Python App, click RESTART."
