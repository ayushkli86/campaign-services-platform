#!/usr/bin/env bash
# Restore a database and/or uploads backup. Stops the app stack first.
# Usage: ./scripts/restore.sh <timestamp> [backup-directory]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

STAMP="${1:?usage: restore.sh <timestamp> [backup-directory]}"
OUT_DIR="${2:-$ROOT/backups}"

# .env supplies defaults, but an explicitly exported value wins.
EXPLICIT_DB="${DATABASE_URL:-}"
EXPLICIT_UPLOADS="${UPLOAD_DIR:-}"
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env || true
  set +a
fi
[[ -n "$EXPLICIT_DB" ]] && export DATABASE_URL="$EXPLICIT_DB"
[[ -n "$EXPLICIT_UPLOADS" ]] && export UPLOAD_DIR="$EXPLICIT_UPLOADS"

if [[ "$DATABASE_URL" != sqlite:* ]]; then
  echo "This script handles SQLite restores. Use your provider's restore tool for $DATABASE_URL" >&2
  exit 1
fi
DB_PATH="${DATABASE_URL#sqlite:///}"
UPLOAD_DIR="${UPLOAD_DIR:-./uploads}"

DB_BACKUP="$OUT_DIR/campaign-$STAMP.db"
UPLOAD_BACKUP="$OUT_DIR/uploads-$STAMP.tar.gz"

[[ -f "$DB_BACKUP" ]] || { echo "Missing $DB_BACKUP" >&2; exit 1; }

echo "Stopping the application stack before restore..."
docker compose stop backend frontend 2>/dev/null || true

cp "$DB_BACKUP" "$DB_PATH"
if [[ -f "$UPLOAD_BACKUP" ]]; then
  TMP_DIR="$(mktemp -d)"
  tar -xzf "$UPLOAD_BACKUP" -C "$TMP_DIR"
  rm -rf "$UPLOAD_DIR"
  mkdir -p "$UPLOAD_DIR"
  # The archive stores files under the directory name used at backup time.
  # Copy its contents into the configured path so restores work even when
  # UPLOAD_DIR has moved since the backup was taken.
  shopt -s nullglob dotglob
  for entry in "$TMP_DIR"/*; do
    if [[ -d "$entry" ]]; then
      cp -a "$entry"/. "$UPLOAD_DIR"/
    else
      cp -a "$entry" "$UPLOAD_DIR"/
    fi
  done
  shopt -u nullglob dotglob
  rm -rf "$TMP_DIR"
fi

echo "Restored $STAMP. Start the stack with: docker compose up -d"
