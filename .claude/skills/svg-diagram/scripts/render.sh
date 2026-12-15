#!/bin/sh
# Usage: render.sh <file.svg> [outdir] — writes <name>-light.png and <name>-dark.png
set -e
f="$1"; out="${2:-$(dirname "$f")}"; n=$(basename "$f" .svg)
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
w=$(grep -o 'width="[0-9]*"' "$f" | head -1 | tr -dc 0-9)
h=$(grep -o 'height="[0-9]*"' "$f" | head -1 | tr -dc 0-9)
xmllint --noout "$f"
"$C" --headless --disable-gpu --hide-scrollbars --blink-settings=preferredColorScheme=1 --window-size=$w,$h --screenshot="$out/$n-light.png" "file://$(cd "$(dirname "$f")" && pwd)/$(basename "$f")" >/dev/null 2>&1
"$C" --headless --disable-gpu --hide-scrollbars --blink-settings=preferredColorScheme=0 --window-size=$w,$h --screenshot="$out/$n-dark.png" "file://$(cd "$(dirname "$f")" && pwd)/$(basename "$f")" >/dev/null 2>&1
echo "$n: $out/$n-light.png $out/$n-dark.png"
