#!/bin/sh
# juscode: daily on a Linux build host (cron). Rebase onto upstream, guard, clean tests,
# push, build the linux-x64 server, publish a release and install it on this machine.
# Any problem opens an issue and pushes nothing.  --force-build builds without new commits.
set -eu
cd "$(dirname "$0")/.."

repo="ugudlado/juscode"
node_version="$(sed -nE 's/.*"node": "([^"]+)".*/\1/p' package.json | head -n1)"
pnpm_version="$(sed -nE 's/.*"packageManager": "pnpm@([^"]+)".*/\1/p' package.json)"
run() { mise x "node@${node_version}" "pnpm@${pnpm_version}" rust@stable -- "$@"; }
work="$(mktemp -d)"
trap 'rm -rf "$work"; run node scripts/juscode-brand.mjs restore >/dev/null 2>&1 || true; git checkout -q -- "*package.json" 2>/dev/null || true' EXIT

# install.sh expects HTTP status codes, so serve the local mirror over loopback HTTP.
serve_mirror() {
  port="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
  python3 -m http.server "$port" --bind 127.0.0.1 --directory "$1" >/dev/null 2>&1 &
  mirror_pid=$!
  sleep 1
  base_url="http://127.0.0.1:${port}"
}

fail() {
  echo "juscode sync failed: $1" >&2
  {
    echo "The upstream sync on $(hostname) stopped at: $1. Nothing was pushed."
    for f in conflicts guard tests build; do
      [ -s "$work/$f.txt" ] && printf '\n### %s\n```\n%s\n```\n' "$f" "$(tail -n 60 "$work/$f.txt")"
    done
    printf '\nFix it in a checkout: rebase onto upstream/main, gate any new call home with a `juscode:` comment, run `node scripts/clean-guard.mjs`, push, then run this script again.\n'
  } > "$work/issue.md"
  gh issue create -R "$repo" --title "Upstream sync needs attention ($(date -u +%F))" --body-file "$work/issue.md" || true
  exit 1
}

git remote get-url upstream >/dev/null 2>&1 || git remote add upstream https://github.com/pingdotgg/t3code.git
git fetch -q --no-tags origin main
git fetch -q --no-tags upstream main
git checkout -q main
git reset -q --hard origin/main
before="$(git rev-parse HEAD)"

if git merge-base --is-ancestor upstream/main HEAD; then
  [ "${1:-}" = "--force-build" ] || { echo "Up to date with upstream."; exit 0; }
else
  if ! git rebase -q upstream/main > "$work/conflicts.txt" 2>&1; then
    git status --short >> "$work/conflicts.txt"
    git rebase --abort
    fail "rebase conflict"
  fi
fi

node scripts/clean-guard.mjs > "$work/guard.txt" 2>&1 || fail "clean guard"
run pnpm install --frozen-lockfile > "$work/build.txt" 2>&1 || fail "pnpm install"
run pnpm exec vp test run apps/server/src/telemetry > "$work/tests.txt" 2>&1 || fail "server clean tests"
run pnpm exec vp test run packages/shared/src/cleanBuild >> "$work/tests.txt" 2>&1 || fail "shared clean tests"

[ "$(git rev-parse HEAD)" = "$before" ] || git push -q --force-with-lease="main:${before}" origin HEAD:main

base="$(sed -nE 's/.*"version": "([0-9]+\.[0-9]+\.[0-9]+).*/\1/p' apps/server/package.json | head -n1)"
version="${base%.*}.$((${base##*.} + 1))-clean.$(date -u +%Y%m%d%H%M)"
sha="$(git rev-parse HEAD)"
{
  run node scripts/juscode-brand.mjs apply
  run node scripts/update-release-package-versions.ts "$version"
  run pnpm exec vp run build:desktop:bundle
  run cargo build --locked --release --manifest-path native/resource-monitor/Cargo.toml
  run node scripts/apply-web-brand-assets.ts production apps/server/dist/client
  run node apps/server/scripts/cli.ts build-exe
  mkdir -p "$work/monitor/linux-x64" "$work/out"
  cp native/resource-monitor/target/release/t3-resource-monitor "$work/monitor/linux-x64/"
  run node scripts/build-cli-archive.ts --platform linux --arch x64 --version "$version" \
    --resource-monitor-dir "$work/monitor" --output-dir "$work/out"
  run node scripts/smoke-cli-archive.ts --archive "$work"/out/*.tar.gz --expect-version "$version"
} >> "$work/build.txt" 2>&1 || fail "server build"

(cd "$work/out" && sha256sum ./*.tar.gz | sed 's# \./# #' > SHA256SUMS)
gh release create "v${version}" "$work"/out/*.tar.gz "$work/out/SHA256SUMS" -R "$repo" --target "$sha" \
  --title "JusCode ${version}" \
  --notes "Built from ${sha} on $(hostname). Server: scripts/clean-update-server.sh. Android: scripts/clean-build-android.sh uploads the APK here."

mkdir -p "$work/mirror/v${version}"
cp "$work"/out/*.tar.gz "$work/out/SHA256SUMS" "$work/mirror/v${version}/"
serve_mirror "$work/mirror"
T3CODE_RELEASE_BASE_URL="$base_url" T3CODE_VERSION="$version" sh scripts/install.sh
kill "$mirror_pid" 2>/dev/null || true
t3="$HOME/.local/bin/t3"
if systemctl --user cat t3code.service >/dev/null 2>&1; then
  "$t3" service install
  "$t3" service restart
fi
echo "Installed JusCode ${version}: $("$t3" --version)"
