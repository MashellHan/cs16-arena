#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -d "$ROOT_DIR/apps/web-classic" ]]; then
  echo "Error: apps/web-classic does not exist yet. Waiting for V3-1/V3-2/V3-3 merge." >&2
  exit 1
fi

echo "[1/2] Building @cs16/web-classic..."
pnpm --filter @cs16/web-classic build

echo "[2/2] Starting CS 1.6 Classic (Xash3D WASM) at http://127.0.0.1:4174"
pnpm --filter @cs16/web-classic preview --host 127.0.0.1 --port 4174 --strictPort
