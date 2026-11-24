#!/bin/sh
# juscode: build and sign the JusCode Android APK (arm64) on a Mac or Linux machine.
#   scripts/clean-build-android.sh [--send <tailscale-device>] [--upload]
# Needs the Android SDK (ANDROID_HOME), mise, and the signing key in ~/.config/juscode
# (password in the macOS Keychain, or JUSCODE_KEYSTORE_PASSWORD).
set -eu
cd "$(dirname "$0")/.."

send="" upload=false
while [ $# -gt 0 ]; do
  case "$1" in
    --send) send="$2"; shift 2 ;;
    --upload) upload=true; shift ;;
    *) echo "Unknown option $1" >&2; exit 2 ;;
  esac
done

node_version="$(sed -nE 's/.*"node": "([^"]+)".*/\1/p' package.json | head -n1)"
pnpm_version="$(sed -nE 's/.*"packageManager": "pnpm@([^"]+)".*/\1/p' package.json)"
run() { mise x "node@${node_version}" "pnpm@${pnpm_version}" java@temurin-17 -- "$@"; }
keystore="$HOME/.config/juscode/android-release.jks"
password="${JUSCODE_KEYSTORE_PASSWORD:-$(security find-generic-password -s juscode-android-keystore -w 2>/dev/null || true)}"
[ -f "$keystore" ] && [ -n "$password" ] || { echo "Signing key or its password is missing." >&2; exit 1; }
: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
export ANDROID_HOME

node scripts/clean-guard.mjs
run pnpm install --frozen-lockfile
# Renames T3 Code to JusCode and swaps in the JC icons for this build only.
trap 'run node scripts/juscode-brand.mjs restore' EXIT
run node scripts/juscode-brand.mjs apply --strict
(
  cd apps/mobile
  APP_VARIANT=production EXPO_NO_GIT_STATUS=1 run ./node_modules/.bin/expo prebuild --clean --platform android
  cd android
  APP_VARIANT=production NODE_ENV=production \
    run ./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
)

version="$(sed -nE 's/.*"version": "([^"]+)".*/\1/p' apps/mobile/package.json | head -n1)-$(git rev-parse --short=8 HEAD)"
mkdir -p release
apk="release/JusCode-${version}-android-arm64.apk"
apksigner="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -n 1)apksigner"
JUSCODE_KEYSTORE_PASSWORD="$password" run "$apksigner" sign --ks "$keystore" --ks-key-alias juscode \
  --ks-pass env:JUSCODE_KEYSTORE_PASSWORD --key-pass env:JUSCODE_KEYSTORE_PASSWORD \
  --out "$apk" apps/mobile/android/app/build/outputs/apk/release/app-release.apk
run "$apksigner" verify "$apk"
echo "Built $apk"

if "$upload"; then
  tag="$(gh release list -R ugudlado/juscode --exclude-drafts --limit 1 --json tagName -q '.[0].tagName')"
  [ -n "$tag" ] && gh release upload "$tag" "$apk" -R ugudlado/juscode --clobber && echo "Uploaded to $tag"
fi
if [ -n "$send" ]; then
  tailscale file cp "$apk" "${send}:" && echo "Sent to ${send}; accept it in the Tailscale app, then install."
fi
