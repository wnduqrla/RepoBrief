#!/bin/sh
# 사용법: sh design/screenshots/render.sh ko|en [높이]  → docs/screenshot-<lang>.png (폭 1600, 높이 x2)
# 현재 캡처 기준 높이: en 416, ko 400
set -e
LANG_ID="$1"; HEIGHT="${2:-440}"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
  --allow-file-access-from-files --user-data-dir="$TMP" --force-device-scale-factor=2 --window-size=800,$HEIGHT \
  --virtual-time-budget=2000 --screenshot="$ROOT/docs/screenshot-$LANG_ID.png" \
  "file://$ROOT/design/screenshots/hero.html?lang=$LANG_ID" >/dev/null 2>&1
rm -rf "$TMP"
# 모서리를 둥글게(반지름 40px) 투명 처리 — 크롬 headless 스크린샷은 알파가 없어서 ffmpeg로 마스크를 씌운다
OUT="$ROOT/docs/screenshot-$LANG_ID.png"
ffmpeg -v error -y -i "$OUT" -vf "format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip(40.5-hypot(max(max(40-X,X-(W-41)),0),max(max(40-Y,Y-(H-41)),0)),0,1)'" "$OUT.tmp.png"
mv "$OUT.tmp.png" "$OUT"
