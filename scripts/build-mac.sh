#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
MACOS_DIR="$ROOT_DIR/apps/macos"
WEB_DIST_DIR="$ROOT_DIR/apps/web/dist"
DIST_DIR="$ROOT_DIR/dist"
APP_NAME="CS 1.6 Arena.app"
APP_BUNDLE="$DIST_DIR/$APP_NAME"
BUILD_TMP="$MACOS_DIR/.build"

echo "[1/5] Building shared & web bundle..."
if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
  (cd "$ROOT_DIR" && pnpm install)
fi
(cd "$ROOT_DIR" && pnpm build)

if [[ ! -f "$WEB_DIST_DIR/index.html" ]]; then
  echo "Error: Web build output not found at $WEB_DIST_DIR/index.html" >&2
  exit 1
fi

echo "[2/5] Generating macOS AppIcon.icns..."
rm -rf "$BUILD_TMP"
mkdir -p "$BUILD_TMP/AppIcon.iconset"

BASE_PNG="$BUILD_TMP/AppIcon-1024.png"
swift "$MACOS_DIR/Scripts/generate_icon.swift" "$BASE_PNG"

for sz in 16 32 128 256 512; do
  sips -z "$sz" "$sz" "$BASE_PNG" --out "$BUILD_TMP/AppIcon.iconset/icon_${sz}x${sz}.png" >/dev/null
  sz2=$((sz * 2))
  sips -z "$sz2" "$sz2" "$BASE_PNG" --out "$BUILD_TMP/AppIcon.iconset/icon_${sz}x${sz}@2x.png" >/dev/null
done
iconutil -c icns "$BUILD_TMP/AppIcon.iconset" -o "$BUILD_TMP/AppIcon.icns"

echo "[3/5] Compiling native Swift binary..."
ARCH="$(uname -m)"
if [[ "$ARCH" == "arm64" ]]; then
  TARGET="arm64-apple-macosx13.0"
else
  TARGET="x86_64-apple-macosx13.0"
fi

SWIFT_SOURCES=(
  "$MACOS_DIR/Sources/LocalStaticServer.swift"
  "$MACOS_DIR/Sources/PointerLockBridge.swift"
  "$MACOS_DIR/Sources/ArenaWebView.swift"
  "$MACOS_DIR/Sources/AppDelegate.swift"
  "$MACOS_DIR/Sources/main.swift"
)

swiftc \
  -O \
  -target "$TARGET" \
  -sdk "$(xcrun --show-sdk-path)" \
  -framework Cocoa \
  -framework WebKit \
  -framework Network \
  -framework CoreGraphics \
  "${SWIFT_SOURCES[@]}" \
  -o "$BUILD_TMP/CS16Arena"

echo "[4/5] Assembling .app bundle at $APP_BUNDLE..."
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources/web"

cp "$BUILD_TMP/CS16Arena" "$APP_BUNDLE/Contents/MacOS/CS16Arena"
chmod +x "$APP_BUNDLE/Contents/MacOS/CS16Arena"
cp "$MACOS_DIR/Info.plist" "$APP_BUNDLE/Contents/Info.plist"
cp "$BUILD_TMP/AppIcon.icns" "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
cp -R "$WEB_DIST_DIR/." "$APP_BUNDLE/Contents/Resources/web/"
printf 'APPL????' > "$APP_BUNDLE/Contents/PkgInfo"

echo "[5/5] Ad-hoc code signing bundle..."
codesign --force --deep --sign - "$APP_BUNDLE"

echo "Built successfully: $APP_BUNDLE"
