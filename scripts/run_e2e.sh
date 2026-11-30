#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

python3 - <<'PY'
import playwright  # noqa: F401
import pytest  # noqa: F401
PY

python3 -m pytest -q e2e "$@"
