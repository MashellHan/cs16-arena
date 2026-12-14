#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENGINE_DIR="$ROOT_DIR/apps/web-classic/public/engine"
XASH_VER="1.2.2"
CS16_VER="0.1.2"

mkdir -p "$ENGINE_DIR/xash" "$ENGINE_DIR/cstrike/cl_dlls" "$ENGINE_DIR/cstrike/dlls"

download_file() {
  local url="$1"
  local dest="$2"
  if [[ -f "$dest" && -s "$dest" ]]; then
    echo "OK (cached): ${dest#$ROOT_DIR/}"
    return 0
  fi
  echo "Downloading: $url -> ${dest#$ROOT_DIR/}"
  curl -fL --retry 3 --connect-timeout 15 -o "$dest.tmp" "$url"
  mv "$dest.tmp" "$dest"
}

echo "=== Fetching xash3d-fwgs@$XASH_VER WASM runtime ==="
XASH_BASE="https://cdn.jsdelivr.net/npm/xash3d-fwgs@${XASH_VER}/dist"
download_file "$XASH_BASE/xash.wasm" "$ENGINE_DIR/xash/xash.wasm"
download_file "$XASH_BASE/filesystem_stdio.wasm" "$ENGINE_DIR/xash/filesystem_stdio.wasm"
download_file "$XASH_BASE/libref_webgl2.wasm" "$ENGINE_DIR/xash/libref_webgl2.wasm"
download_file "$XASH_BASE/libref_soft.wasm" "$ENGINE_DIR/xash/libref_soft.wasm"
download_file "$XASH_BASE/libmenu.wasm" "$ENGINE_DIR/xash/libmenu.wasm"
download_file "$XASH_BASE/valve/extras.pk3" "$ENGINE_DIR/xash/extras.pk3"

echo "=== Fetching cs16-client@$CS16_VER WASM libraries + YaPB + extras.pk3 ==="
CS16_BASE="https://cdn.jsdelivr.net/npm/cs16-client@${CS16_VER}/dist/cstrike"
download_file "$CS16_BASE/cl_dlls/client_emscripten_wasm32.wasm" "$ENGINE_DIR/cstrike/cl_dlls/client_emscripten_wasm32.wasm"
download_file "$CS16_BASE/cl_dlls/menu_emscripten_wasm32.wasm" "$ENGINE_DIR/cstrike/cl_dlls/menu_emscripten_wasm32.wasm"
download_file "$CS16_BASE/dlls/cs_emscripten_wasm32.wasm" "$ENGINE_DIR/cstrike/dlls/cs_emscripten_wasm32.wasm"
download_file "$CS16_BASE/dlls/yapb_emscripten_wasm32.wasm" "$ENGINE_DIR/cstrike/dlls/yapb_emscripten_wasm32.wasm"
download_file "$CS16_BASE/extras.pk3" "$ENGINE_DIR/cstrike/extras.pk3"

echo "=== Verification ==="
ls -lh "$ENGINE_DIR/xash" "$ENGINE_DIR/cstrike/cl_dlls" "$ENGINE_DIR/cstrike/dlls" "$ENGINE_DIR/cstrike/extras.pk3"
