#!/bin/sh
# juscode: build the macOS desktop app (Apple silicon) from this checkout.
#
#   scripts/clean-build-mac.sh
#
# Produces release/*.dmg. The app is not signed or notarized, so after copying it to
# /Applications run:  xattr -dr com.apple.quarantine "/Applications/T3 Code.app"
# It has no update feed, so it never updates itself from upstream; rebuild to update.
# Needs node and pnpm (versions from package.json, via mise) and a Rust toolchain.
set -eu
cd "$(dirname "$0")/.."

node_version="$(sed -nE 's/.*"node": "([^"]+)".*/\1/p' package.json | head -n1)"
pnpm_version="$(sed -nE 's/.*"packageManager": "pnpm@([^"]+)".*/\1/p' package.json)"
run() { mise x "node@${node_version}" "pnpm@${pnpm_version}" -- "$@"; }

node scripts/clean-guard.mjs

base="$(sed -nE 's/.*"version": "([0-9]+\.[0-9]+\.[0-9]+).*/\1/p' apps/server/package.json | head -n1)"
patch="${base##*.}"
version="${base%.*}.$((patch + 1))-clean.local$(date +%Y%m%d%H%M)"

# update-release-package-versions edits package.json files; put them back afterwards.
# juscode-brand.mjs renames T3 Code to JusCode and swaps in the JC icons for this build only.
trap 'run node scripts/juscode-brand.mjs restore; git checkout -q -- "*package.json"' EXIT

run pnpm install --frozen-lockfile
run node scripts/juscode-brand.mjs apply --strict
run node scripts/update-release-package-versions.ts "$version"
run pnpm exec vp run build:desktop:bundle
run node scripts/juscode-brand.mjs check apps/desktop/dist-electron apps/server/dist
cargo build --locked --release --manifest-path native/resource-monitor/Cargo.toml --target aarch64-apple-darwin
T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=true \
  run pnpm exec vp run dist:desktop:artifact --platform mac --target dmg --arch arm64 \
  --build-version "$version" --skip-build --verbose

echo
echo "Built $version:"
ls -1 release/*.dmg
