#!/usr/bin/env bash
# Create a consistent backup of the SQLite database and private uploads.
# Usage: ./scripts/backup.sh [output-directory]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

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
  echo "This script handles SQLite backups. Use your provider's dump tool for $DATABASE_URL" >&2
  exit 1
fi
DB_PATH="${DATABASE_URL#sqlite:///}"
UPLOAD_DIR="${UPLOAD_DIR:-./uploads}"
OUT_DIR="${1:-$ROOT/backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$OUT_DIR"

if command -v sqlite3 >/dev/null 2>&1 && [[ -f "$DB_PATH" ]]; then
  # SQLite's backup API produces a consistent copy even with readers active.
  sqlite3 "$DB_PATH" ".backup '$OUT_DIR/campaign-$STAMP.db'"
else
  echo "sqlite3 CLI unavailable; copying database file directly (stop the app first)." >&2
  cp "$DB_PATH" "$OUT_DIR/campaign-$STAMP.db"
fi

if [[ -d "$UPLOAD_DIR" ]]; then
  tar -czf "$OUT_DIR/uploads-$STAMP.tar.gz" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
fi

# Keep only the 14 most recent backup sets.
find "$OUT_DIR" -maxdepth 1 -name 'campaign-*.db' -printf '%T@ %p\n' \
  | sort -rn | tail -n +15 | cut -d' ' -f2- | xargs -r rm -f
find "$OUT_DIR" -maxdepth 1 -name 'uploads-*.tar.gz' -printf '%T@ %p\n' \
  | sort -rn | tail -n +15 | cut -d' ' -f2- | xargs -r rm -f

echo "Backup written to $OUT_DIR (timestamp $STAMP)"
