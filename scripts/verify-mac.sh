#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_BUNDLE="$ROOT_DIR/dist/CS 1.6 Arena.app"
APP_BIN="$APP_BUNDLE/Contents/MacOS/CS16Arena"

if [[ ! -d "$APP_BUNDLE" || ! -x "$APP_BIN" ]]; then
  echo "Error: $APP_BUNDLE not found. Run bash scripts/build-mac.sh first." >&2
  exit 1
fi

echo "[1/3] Verifying code signature..."
codesign --verify --deep --strict "$APP_BUNDLE"

echo "[2/3] Launching CS 1.6 Arena.app and verifying loopback HTTP server..."
EXISTING_PIDS="$(pgrep -x CS16Arena || true)"
LAUNCHED_PID=""
cleanup() {
  if [[ -n "${LAUNCHED_PID:-}" ]]; then
    kill "$LAUNCHED_PID" 2>/dev/null || true
    for _ in $(seq 1 10); do
      if ! kill -0 "$LAUNCHED_PID" 2>/dev/null; then
        break
      fi
      sleep 0.2
    done
    kill -9 "$LAUNCHED_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

open -n "$APP_BUNDLE"

# Wait up to 8s for the newly launched CS16Arena process to appear and bind its loopback port
PID=""
PORT=""
for _ in $(seq 1 16); do
  CURRENT_PIDS="$(pgrep -x CS16Arena || true)"
  for candidate in $CURRENT_PIDS; do
    if ! grep -qx "$candidate" <<<"$EXISTING_PIDS"; then
      PID="$candidate"
      break
    fi
  done
  if [[ -n "$PID" ]]; then
    LAUNCHED_PID="$PID"
    PORT="$(lsof -Pan -p "$PID" -iTCP -sTCP:LISTEN 2>/dev/null | sed -n 's/.*127\.0\.0\.1:\([0-9]*\).*/\1/p' | head -n 1 || true)"
    if [[ -n "$PORT" ]]; then
      break
    fi
  fi
  sleep 0.5
done

if [[ -z "$PID" ]]; then
  echo "Error: CS16Arena process failed to stay alive." >&2
  exit 1
fi
if [[ -z "$PORT" ]]; then
  echo "Error: CS16Arena (PID=$PID) did not bind a loopback HTTP port within timeout." >&2
  exit 1
fi

echo "CS16Arena running (PID=$PID, loopback port=$PORT)"

echo "[3/3] Probing served assets & MIME types..."
python3 - <<PY
import urllib.request, re

port = $PORT
with urllib.request.urlopen(f"http://127.0.0.1:{port}/index.html", timeout=5) as r:
    assert r.status == 200
    assert "text/html" in r.headers.get("Content-Type", "")
    coop = r.headers.get("Cross-Origin-Opener-Policy", "")
    coep = r.headers.get("Cross-Origin-Embedder-Policy", "")
    assert coop == "same-origin", f"Unexpected COOP header: {coop}"
    assert coep == "credentialless", f"Unexpected COEP header: {coep}"
    print(f"OK COOP/COEP headers -> {coop} / {coep}")
    html = r.read().decode("utf-8")

js_match = re.search(r'src="([^"]+\.js)"', html)
css_match = re.search(r'href="([^"]+\.css)"', html)
assert js_match and css_match, "Missing built JS/CSS assets in index.html"

for asset, expected in [(js_match.group(1), "application/javascript"), (css_match.group(1), "text/css")]:
    clean = asset.lstrip("./")
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/{clean}", timeout=5) as r:
        assert r.status == 200
        ct = r.headers.get("Content-Type", "")
        assert expected in ct, f"Unexpected Content-Type for {clean}: {ct}"
        print(f"OK {clean} -> {ct} ({len(r.read())} bytes)")

# Verify HEAD returns 200 with Content-Length > 0 and empty body
head_req = urllib.request.Request(f"http://127.0.0.1:{port}/index.html", method="HEAD")
with urllib.request.urlopen(head_req, timeout=5) as r:
    assert r.status == 200, f"Expected 200 for HEAD, got {r.status}"
    cl = int(r.headers.get("Content-Length", "0"))
    assert cl > 0, f"Expected positive Content-Length on HEAD, got {cl}"
    body = r.read()
    assert len(body) == 0, f"Expected empty body on HEAD, got {len(body)} bytes"
    print(f"OK HEAD /index.html -> 200 (Content-Length: {cl}, body=0B)")

# Verify HEAD on missing file returns 404 with empty body (RFC 9110 §9.3.2)
head404_req = urllib.request.Request(f"http://127.0.0.1:{port}/nonexistent-probe.txt", method="HEAD")
try:
    urllib.request.urlopen(head404_req, timeout=5)
    raise AssertionError("HEAD on missing file unexpectedly succeeded")
except urllib.error.HTTPError as e:
    assert e.code == 404, f"Expected 404 for HEAD missing file, got {e.code}"
    body = e.read()
    assert len(body) == 0, f"Expected empty body on HEAD 404, got {len(body)} bytes"
    print("OK HEAD /nonexistent-probe.txt -> 404 (body=0B)")

# Verify unsupported HTTP method (POST) returns 405 with Allow: GET, HEAD
post_req = urllib.request.Request(f"http://127.0.0.1:{port}/index.html", method="POST")
try:
    urllib.request.urlopen(post_req, timeout=5)
    raise AssertionError("POST unexpectedly succeeded")
except urllib.error.HTTPError as e:
    assert e.code == 405, f"Expected 405 for POST, got {e.code}"
    allow = e.headers.get("Allow", "")
    assert "GET" in allow and "HEAD" in allow, f"Missing Allow header on 405: {allow}"
    print(f"OK POST /index.html -> 405 (Allow: {allow})")

# Verify /favicon.ico returns 204 instead of 404
req = urllib.request.Request(f"http://127.0.0.1:{port}/favicon.ico")
with urllib.request.urlopen(req, timeout=5) as r:
    assert r.status in (200, 204), f"Unexpected favicon status {r.status}"
    print(f"OK /favicon.ico -> {r.status}")

# Verify HTTP Range (206 Partial Content) & path traversal protection (403)
range_req = urllib.request.Request(
    f"http://127.0.0.1:{port}/index.html",
    headers={"Range": "bytes=0-15"},
)
with urllib.request.urlopen(range_req, timeout=5) as r:
    assert r.status == 206, f"Expected 206 for Range request, got {r.status}"
    chunk = r.read()
    assert len(chunk) == 16, f"Expected 16 bytes for bytes=0-15, got {len(chunk)}"
    assert "bytes 0-15/" in r.headers.get("Content-Range", ""), "Missing Content-Range header"
    print(f"OK Range bytes=0-15 -> 206 ({r.headers.get('Content-Range')})")

# Verify suffix Range (bytes=-16) & query-string stripping on static files
suffix_req = urllib.request.Request(
    f"http://127.0.0.1:{port}/index.html?v=smoke123",
    headers={"Range": "bytes=-16"},
)
with urllib.request.urlopen(suffix_req, timeout=5) as r:
    assert r.status == 206, f"Expected 206 for suffix Range, got {r.status}"
    tail = r.read()
    assert len(tail) == 16, f"Expected 16 bytes for bytes=-16, got {len(tail)}"
    assert tail == html.encode("utf-8")[-16:], "Suffix Range payload mismatch"
    print(f"OK Suffix Range bytes=-16 (?v=smoke123) -> 206 ({r.headers.get('Content-Range')})")

# Verify out-of-bounds Range returns 416 Range Not Satisfiable with Content-Range: bytes */<size>
oob_req = urllib.request.Request(
    f"http://127.0.0.1:{port}/index.html",
    headers={"Range": "bytes=999999-"},
)
try:
    urllib.request.urlopen(oob_req, timeout=5)
    raise AssertionError("Out-of-bounds Range unexpectedly succeeded")
except urllib.error.HTTPError as e:
    assert e.code == 416, f"Expected 416 for OOB Range, got {e.code}"
    cr = e.headers.get("Content-Range", "")
    assert cr.startswith("bytes */"), f"Unexpected 416 Content-Range: {cr}"
    print(f"OK OOB Range bytes=999999- -> 416 ({cr})")

try:
    urllib.request.urlopen(f"http://127.0.0.1:{port}/%2e%2e/%2e%2e/Info.plist", timeout=5)
    raise AssertionError("Path traversal unexpectedly succeeded")
except urllib.error.HTTPError as e:
    assert e.code in (400, 403, 404), f"Unexpected traversal status: {e.code}"
    print(f"OK path traversal blocked -> HTTP {e.code}")

# Verify extensionless '..' traversal is explicitly rejected with 403 (not SPA fallback 200)
try:
    urllib.request.urlopen(f"http://127.0.0.1:{port}/sub/%2e%2e/secret", timeout=5)
    raise AssertionError("Extensionless '..' traversal unexpectedly succeeded")
except urllib.error.HTTPError as e:
    assert e.code == 403, f"Expected 403 for extensionless '..' traversal, got {e.code}"
    print(f"OK extensionless '..' traversal blocked -> HTTP {e.code}")

# Verify NUL byte in percent-encoded path returns 400 Bad Request
try:
    urllib.request.urlopen(f"http://127.0.0.1:{port}/index.html%00.txt", timeout=5)
    raise AssertionError("NUL byte path unexpectedly succeeded")
except urllib.error.HTTPError as e:
    assert e.code == 400, f"Expected 400 for NUL byte path, got {e.code}"
    print(f"OK NUL path rejected -> HTTP {e.code}")

# Verify oversized request headers (>64 KiB) return 431 Request Header Fields Too Large
import socket
with socket.create_connection(("127.0.0.1", port), timeout=5) as sock:
    oversized = b"GET /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Pad: " + (b"A" * 70000) + b"\r\n\r\n"
    sock.sendall(oversized)
    resp = sock.recv(512).decode("utf-8", errors="replace")
    assert resp.startswith("HTTP/1.1 431"), f"Expected HTTP 431 for oversized headers, got: {resp[:80]!r}"
    print("OK oversized headers (>64KiB) -> HTTP 431")
PY

echo "macOS App smoke verification PASSED."
