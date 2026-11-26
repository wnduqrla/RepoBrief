#!/bin/sh
# 사용법: sh design/screenshots/render.sh ko|en  → docs/screenshot-<lang>.png (1600x720)
set -e
LANG_ID="$1"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --allow-file-access-from-files --user-data-dir="$TMP" --force-device-scale-factor=2 --window-size=800,360 \
  --virtual-time-budget=2000 --screenshot="$ROOT/docs/screenshot-$LANG_ID.png" \
  "file://$ROOT/design/screenshots/hero.html?lang=$LANG_ID" >/dev/null 2>&1
rm -rf "$TMP"
