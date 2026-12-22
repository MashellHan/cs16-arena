#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"
PORT="${CS16_WEB_PORT:-4173}"
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Error: Port $PORT is already in use. Stop the existing server or set CS16_WEB_PORT=<port>." >&2
  exit 1
fi
pnpm build
echo "Starting CS 1.6 Arena Web client at http://127.0.0.1:$PORT"
pnpm --filter @cs16/web preview --host 127.0.0.1 --port "$PORT" --strictPort
