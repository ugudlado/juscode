#!/bin/sh
# juscode: builds the headless JusCode server for this Mac (darwin-arm64) from this checkout and
# installs it as the `juscode` command. It does not start or restart the background service;
# run `juscode service install` (or `juscode service restart`) afterwards.
set -eu
cd "$(dirname "$0")/.."

node_version="$(sed -nE 's/.*"node": "([^"]+)".*/\1/p' package.json | head -n1)"
pnpm_version="$(sed -nE 's/.*"packageManager": "pnpm@([^"]+)".*/\1/p' package.json)"
# The build steps spawn `vp`, which this repo provides.
export PATH="$PWD/node_modules/.bin:$PATH"
run() { mise x "node@${node_version}" "pnpm@${pnpm_version}" -- "$@"; }
work="$(mktemp -d)"
trap 'rm -rf "$work"; run node scripts/juscode-brand.mjs restore; git checkout -q -- "*package.json"; kill "${mirror_pid:-}" 2>/dev/null || true' EXIT

node scripts/clean-guard.mjs

base="$(sed -nE 's/.*"version": "([0-9]+\.[0-9]+\.[0-9]+).*/\1/p' apps/server/package.json | head -n1)"
version="${base%.*}.$((${base##*.} + 1))-clean.local$(date +%Y%m%d%H%M)"

run pnpm install --frozen-lockfile
run node scripts/juscode-brand.mjs apply --strict
run node scripts/update-release-package-versions.ts "$version"
run pnpm exec vp run build:desktop:bundle
cargo build --locked --release --manifest-path native/resource-monitor/Cargo.toml --target aarch64-apple-darwin
run node scripts/apply-web-brand-assets.ts production apps/server/dist/client
run node scripts/juscode-brand.mjs check apps/server/dist
run node apps/server/scripts/cli.ts build-exe
mkdir -p "$work/monitor/darwin-arm64" "$work/out"
cp native/resource-monitor/target/aarch64-apple-darwin/release/t3-resource-monitor "$work/monitor/darwin-arm64/"
run node scripts/build-cli-archive.ts --platform mac --arch arm64 --version "$version" \
  --resource-monitor-dir "$work/monitor" --output-dir "$work/out"
run node scripts/smoke-cli-archive.ts --archive "$work"/out/*.tar.gz --expect-version "$version"

# install.sh expects HTTP status codes, so serve the archive over loopback HTTP.
mkdir -p "$work/mirror/v${version}"
[ -f "$work/out/SHA256SUMS" ] || (cd "$work/out" && shasum -a 256 ./*.tar.gz | sed 's# \./# #' > SHA256SUMS)
cp "$work"/out/*.tar.gz "$work/out/SHA256SUMS" "$work/mirror/v${version}/"
port="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
python3 -m http.server "$port" --bind 127.0.0.1 --directory "$work/mirror" >/dev/null 2>&1 &
mirror_pid=$!
sleep 1
bin="${T3CODE_INSTALL_BIN_DIR:-$HOME/.local/bin}"
# A desktop-app `t3` link would make install.sh write through it into the app's launcher.
[ -L "$bin/t3" ] && rm -f "$bin/t3"
T3CODE_RELEASE_BASE_URL="http://127.0.0.1:${port}" T3CODE_VERSION="$version" sh scripts/install.sh
kill "$mirror_pid" 2>/dev/null || true

# The command is `juscode`; install.sh names it upstream's `t3`.
mv -f "$bin/t3" "$bin/juscode"
echo "Installed JusCode ${version}: $("$bin/juscode" --version)"
