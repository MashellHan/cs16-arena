#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"
pnpm build
echo "Starting CS 1.6 Arena Web client at http://127.0.0.1:4173"
pnpm preview
