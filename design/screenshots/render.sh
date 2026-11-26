#!/bin/sh
# 사용법: sh design/screenshots/render.sh ko|en  → docs/screenshot-<lang>.png (폭 1600, 높이는 내용에 맞춤)
set -e
LANG_ID="$1"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
URL="file://$ROOT/design/screenshots/hero.html?lang=$LANG_ID"
OUT="$ROOT/docs/screenshot-$LANG_ID.png"
TMP="$(mktemp -d)"

# 1) 내용 높이 재기: hero.html이 document.title에 높이를 적어 둔다
HEIGHT=$("$CHROME" --headless=new --disable-gpu --allow-file-access-from-files --user-data-dir="$TMP" \
  --window-size=800,1200 --virtual-time-budget=2000 --dump-dom "$URL" 2>/dev/null | sed -n 's:.*<title>\([0-9]*\)</title>.*:\1:p' | head -1)

# 2) 그 높이로 2배 렌더
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
  --allow-file-access-from-files --user-data-dir="$TMP" --force-device-scale-factor=2 --window-size=800,"$HEIGHT" \
  --virtual-time-budget=2000 --screenshot="$OUT" "$URL" >/dev/null 2>&1
rm -rf "$TMP"

# 3) 모서리를 둥글게(반지름 40px) 투명 처리 — 크롬 headless 스크린샷은 알파가 없어서 ffmpeg로 마스크를 씌운다
ffmpeg -v error -y -i "$OUT" -vf "format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip(40.5-hypot(max(max(40-X,X-(W-41)),0),max(max(40-Y,Y-(H-41)),0)),0,1)'" "$OUT.tmp.png"
mv "$OUT.tmp.png" "$OUT"
echo "$OUT (800x$HEIGHT @2x)"
