#!/usr/bin/env bash
# The build host builds the linux server (it serves the web app), publishes release
# v<version> and installs it: scripts/clean-vps-sync.sh without its upstream rebase (done
# and pushed already) and typecheck (passed on the Mac; the VPS runs out of memory on it).
# Re-running after a success only reads the result back.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
sha="$(field "$OUT_DIR/sync.json" sha)"
sha8="${sha:0:8}"
# shellcheck disable=SC2087 # $sha expands here; the escaped variables expand on the VPS.
result="$(ssh -o ConnectTimeout=20 "$VPS" sh -s <<REMOTE
set -e
cd ~/code/juscode
log=~/.t3/juscode-release-$sha8.log
if [ -f "\$log" ] && grep -q "^Installed JusCode" "\$log"; then grep "^Installed JusCode" "\$log" | tail -1; exit 0; fi
git fetch -q --no-tags origin main && git checkout -q main && git reset -q --hard origin/main
[ "\$(git rev-parse HEAD)" = "$sha" ] || { echo "VPS main is \$(git rev-parse HEAD), not $sha"; exit 1; }
sed -e "/git fetch -q --no-tags upstream main/d" \
  -e "s/^if git merge-base --is-ancestor upstream\/main HEAD; then/if true; then/" \
  -e "/^if ! run pnpm exec vp run typecheck/,/^fi\$/d" scripts/clean-vps-sync.sh > scripts/.oneoff-build.sh
rc=0
JUSCODE_SYNC_FRESH=1 MISE_AQUA_GITHUB_ATTESTATIONS=false flock -n /tmp/juscode-oneoff.lock \
  sh scripts/.oneoff-build.sh --force-build > "\$log" 2>&1 || rc=\$?
rm -f scripts/.oneoff-build.sh
[ "\$rc" = 0 ] || { tail -40 "\$log"; exit "\$rc"; }
grep "^Installed JusCode" "\$log" | tail -1
REMOTE
)" || fail "VPS release failed: $(printf '%s' "$result" | tail -20)"
version="$(printf '%s\n' "$result" | sed -nE 's/^Installed JusCode ([^:]+):.*/\1/p' | tail -1)"
[ -n "$version" ] || fail "could not read the installed version from: $result"
printf '{"version": "%s", "tag": "v%s", "url": "https://github.com/%s/releases/tag/v%s"}\n' \
  "$version" "$version" "$FORK" "$version" > "$OUT_DIR/vps-release.json"
completed "{\"version\": $(json "$version")}"
