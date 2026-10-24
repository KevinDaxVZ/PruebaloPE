#!/usr/bin/env bash
# Levanta todo en desarrollo: Postgres local, API (:8000) y web (:3000)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/scripts/dev-db.sh" status >/dev/null 2>&1 || "$ROOT/scripts/dev-db.sh" start
(cd "$ROOT/apps/api" && uv run alembic upgrade head)
trap 'kill 0' EXIT
(cd "$ROOT/apps/api" && uv run fastapi dev app/main.py --port 8000 --root-path /api) &
(cd "$ROOT/apps/web" && pnpm dev) &
wait
