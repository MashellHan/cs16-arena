#!/usr/bin/env bash
set -euo pipefail

# Fetches Counter-Strike 1.6 / Half-Life (App 90 HLDS or App 10/70 client) assets
# via native macOS ARM64 SteamRE/DepotDownloader and packages them into:
#   apps/web-classic/public/game-assets/valve.zip
# Note: All downloaded Valve/CS1.6 assets are strictly excluded from git via .gitignore.

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TOOLS_DIR="$ROOT_DIR/tools/depotdownloader"
WORK_DIR="$ROOT_DIR/.tmp-cs16-assets"
OUT_DIR="$ROOT_DIR/apps/web-classic/public/game-assets"
OUT_ZIP="$OUT_DIR/valve.zip"

DD_VERSION="3.4.0"
DD_URL="https://github.com/SteamRE/DepotDownloader/releases/download/DepotDownloader_${DD_VERSION}/DepotDownloader-macos-arm64.zip"
DD_BIN="$TOOLS_DIR/DepotDownloader"

MODE="auto" # auto | anonymous-hlds | steam-client
STEAM_USER="${STEAM_USER:-}"
STEAM_PASS="${STEAM_PASS:-}"
KEEP_TMP=0
SLIM_CS16=1

usage() {
  cat <<EOF
Usage: bash scripts/fetch-cs16-assets.sh [options]

Options:
  --anonymous-hlds   Attempt anonymous download of Steam App 90 (HLDS cstrike + valve)
  --steam-user USER  Steam username (for owned App 10 / App 70 full client download)
  --steam-pass PASS  Steam password (or omit to enter interactively / QR via DepotDownloader)
  --full             Include HL1 single-player campaign maps and native OS binaries in valve.zip
  --keep-tmp         Keep $WORK_DIR after packing (by default cleaned up to save ~2GB disk)
  --help             Show this help

Output:
  $OUT_ZIP (gitignored)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --anonymous-hlds) MODE="anonymous-hlds"; shift ;;
    --steam-user) STEAM_USER="${2:-}"; MODE="steam-client"; shift 2 ;;
    --steam-pass) STEAM_PASS="${2:-}"; shift 2 ;;
    --full) SLIM_CS16=0; shift ;;
    --keep-tmp) KEEP_TMP=1; shift ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown arg: $1"; usage; exit 1 ;;
  esac
done

mkdir -p "$TOOLS_DIR" "$OUT_DIR"

if [[ ! -x "$DD_BIN" ]]; then
  echo "[1/4] Downloading DepotDownloader ${DD_VERSION} (macos-arm64)..."
  curl -fL --retry 3 -o "$TOOLS_DIR/dd.zip" "$DD_URL"
  unzip -oq "$TOOLS_DIR/dd.zip" -d "$TOOLS_DIR"
  chmod +x "$DD_BIN"
  rm -f "$TOOLS_DIR/dd.zip"
else
  echo "[1/4] Using cached DepotDownloader at $DD_BIN"
fi

rm -rf "$WORK_DIR/stage"
mkdir -p "$WORK_DIR/stage"

if [[ "$MODE" == "steam-client" && -n "$STEAM_USER" ]]; then
  echo "[2/4] Downloading owned Steam App 10 (Counter-Strike) & App 70 (Half-Life) via DepotDownloader..."
  AUTH_ARGS=(-username "$STEAM_USER")
  if [[ -n "$STEAM_PASS" ]]; then
    AUTH_ARGS+=(-password "$STEAM_PASS")
  fi
  "$DD_BIN" -app 10 -os windows -dir "$WORK_DIR/app10" "${AUTH_ARGS[@]}" -remember-password || true
  "$DD_BIN" -app 70 -os windows -dir "$WORK_DIR/app70" "${AUTH_ARGS[@]}" -remember-password || true
  [[ -d "$WORK_DIR/app70/valve" ]] && cp -R "$WORK_DIR/app70/valve" "$WORK_DIR/stage/"
  [[ -d "$WORK_DIR/app10/cstrike" ]] && cp -R "$WORK_DIR/app10/cstrike" "$WORK_DIR/stage/"
  [[ -d "$WORK_DIR/app10/valve" && ! -d "$WORK_DIR/stage/valve" ]] && cp -R "$WORK_DIR/app10/valve" "$WORK_DIR/stage/"
else
  echo "[2/4] Downloading Steam App 90 (HLDS mod cstrike + valve) anonymously via DepotDownloader..."
  if [[ ! -d "$WORK_DIR/app90/cstrike" || ! -d "$WORK_DIR/app90/valve" ]]; then
    "$DD_BIN" -app 90 -os windows -dir "$WORK_DIR/app90" -max-downloads 8 || true
    if [[ ! -d "$WORK_DIR/app90/cstrike" ]]; then
      "$DD_BIN" -app 90 -depot 95 -os windows -dir "$WORK_DIR/app90" -max-downloads 8 || true
      "$DD_BIN" -app 90 -depot 97 -os windows -dir "$WORK_DIR/app90" -max-downloads 8 || true
    fi
  else
    echo "  Reusing existing $WORK_DIR/app90 download cache."
  fi
  [[ -d "$WORK_DIR/app90/valve" ]] && cp -R "$WORK_DIR/app90/valve" "$WORK_DIR/stage/"
  [[ -d "$WORK_DIR/app90/cstrike" ]] && cp -R "$WORK_DIR/app90/cstrike" "$WORK_DIR/stage/"
fi

if [[ "$SLIM_CS16" == "1" ]]; then
  echo "[2.5/4] Trimming native OS binaries & HL1 SP campaign maps for fast browser loading (use --full to keep all)..."
  find "$WORK_DIR/stage" -type f \( -name "*.dll" -o -name "*.so" -o -name "*.dylib" -o -name "*.exe" -o -name "*.pdb" -o -name "*.lib" \) -delete
  rm -rf "$WORK_DIR/stage/valve/maps" "$WORK_DIR/stage/valve/media"
fi

echo "[3/4] Checking fetched asset completeness..."
python3 - <<PY
import os, sys

stage = "$WORK_DIR/stage"
required = [
    "cstrike/liblist.gam",
    "cstrike/maps/de_dust2.bsp",
    "cstrike/maps/de_inferno.bsp",
    "cstrike/maps/cs_italy.bsp",
    "cstrike/models/v_ak47.mdl",
    "cstrike/models/v_m4a1.mdl",
    "cstrike/models/v_awp.mdl",
    "cstrike/models/player/sas/sas.mdl",
    "cstrike/models/player/terror/terror.mdl",
    "cstrike/cs_dust.wad",
    "cstrike/cstrike.wad",
    "cstrike/sound/weapons/ak47-1.wav",
    "cstrike/sprites/hud.txt",
    "cstrike/gfx/palette.lmp",
    "valve/liblist.gam",
    "valve/halflife.wad",
    "valve/gfx/palette.lmp",
]

present = []
missing = []
for rel in required:
    full = os.path.join(stage, rel)
    if os.path.isfile(full) and os.path.getsize(full) > 0:
        present.append(rel)
    else:
        missing.append(rel)

total_files = sum(len(files) for _, _, files in os.walk(stage))
cstrike_maps = sorted(
    f[:-4] for f in os.listdir(os.path.join(stage, "cstrike/maps"))
    if f.lower().endswith(".bsp")
) if os.path.isdir(os.path.join(stage, "cstrike/maps")) else []

print(f"Total staged files: {total_files} ({len(cstrike_maps)} CS maps)")
print(f"Required files present: {len(present)}/{len(required)}")
if missing:
    print("Missing required files:")
    for k in missing:
        print(f"  - {k}")
    sys.exit(1)
PY

if [[ -d "$WORK_DIR/stage/valve" && -d "$WORK_DIR/stage/cstrike" ]]; then
  echo "[4/4] Packing staged assets into $OUT_ZIP..."
  rm -f "$OUT_ZIP"
  (cd "$WORK_DIR/stage" && zip -rq "$OUT_ZIP" valve cstrike)
  ls -lh "$OUT_ZIP"
else
  echo "[4/4] Missing valve/ or cstrike/ folder in $WORK_DIR/stage."
  exit 2
fi

if [[ "$KEEP_TMP" == "0" ]]; then
  echo "Cleaning up temporary staging directory $WORK_DIR..."
  rm -rf "$WORK_DIR"
fi
