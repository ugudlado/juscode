#!/usr/bin/env bash
# juscode: renders the JC icons from src/*.svg into files/<repo path>; needs rsvg-convert and magick.
set -euo pipefail
cd "$(dirname "$0")"
out=files; rm -rf "$out"; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
png() { mkdir -p "$(dirname "$out/$3")"; rsvg-convert -w "$2" -h "$2" "src/$1" -o "$out/$3"; }
# White JC on a transparent canvas of size $2, glyph $3 px wide, centred at ($4,$5).
glyph() {
  local k; k=$(echo "$3 / 96.221" | bc -l)
  mkdir -p "$(dirname "$out/$1")"
  sed "s#<path #<path transform=\"translate($4 $5) scale($k) translate(-64 -65)\" #; s#width=\"128\" height=\"128\" viewBox=\"0 0 128 128\"#width=\"$2\" height=\"$2\" viewBox=\"0 0 $2 $2\"#" src/mark.svg > "$tmp/g.svg"
  rsvg-convert "$tmp/g.svg" -o "$out/$1"
}
ico() { local args=(); for s in 16 32 48 64 128 256; do rsvg-convert -w $s -h $s "src/logo.svg" -o "$tmp/$s.png"; args+=("$tmp/$s.png"); done; mkdir -p "$(dirname "$out/$1")"; magick "${args[@]}" "$out/$1"; }

cp src/logo.svg "$tmp/" && mkdir -p "$out/assets/prod" && cp src/logo.svg "$out/assets/prod/logo.svg"
png macos.svg 1024 assets/prod/black-macos-1024.png
png ios.svg 1024 assets/prod/black-ios-1024.png
png ios.svg 1024 assets/prod/black-universal-1024.png
png logo.svg 16 assets/prod/t3-black-web-favicon-16x16.png
png logo.svg 32 assets/prod/t3-black-web-favicon-32x32.png
png logo.svg 180 assets/prod/t3-black-web-apple-touch-180.png
png logo.svg 192 assets/prod/t3-black-web-icon-192x192.png
png logo.svg 512 assets/prod/t3-black-web-icon-512x512.png
ico assets/prod/t3-black-web-favicon.ico
ico assets/prod/t3-black-windows.ico
for f in favicon-16x16.png favicon-32x32.png apple-touch-icon.png icon-192x192.png icon-512x512.png favicon.ico; do
  src=$(echo "$f" | sed 's/^favicon-/t3-black-web-favicon-/; s/^apple-touch-icon/t3-black-web-apple-touch-180/; s/^icon-/t3-black-web-icon-/; s/^favicon.ico/t3-black-web-favicon.ico/')
  mkdir -p "$out/apps/web/public"; cp "$out/assets/prod/$src" "$out/apps/web/public/$f"
done
glyph apps/mobile/assets/android-icon-foreground.png 432 208 216 216
glyph apps/mobile/assets/android-icon-mark.png 432 279 216 214
glyph apps/mobile/assets/android-splash-icon-prod.png 1152 553 576 576
glyph apps/mobile/assets/android-notification-icon.png 96 64 48 48
# Icon Composer layer (macOS 26 / iOS): the glyph alone, same 128 canvas as upstream's text.svg.
mkdir -p "$out/assets/prod/app-icon.icon/Assets" && cp src/mark.svg "$out/assets/prod/app-icon.icon/Assets/text.svg"
find "$out" -type f | sort
