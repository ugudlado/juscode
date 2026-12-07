#!/usr/bin/env bash
# On this Mac: the Android APK, the headless server (installed as `juscode`, not restarted)
# and the desktop DMG, built from the pushed commit in its own worktree.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
sha="$(field "$OUT_DIR/sync.json" sha)"
sha8="${sha:0:8}"
out="$RELEASES/$sha8"
apk="$(ls "$out"/*.apk 2>/dev/null | head -1)"
dmg="$(ls "$out"/*.dmg 2>/dev/null | head -1)"
if [ -z "$apk" ] || [ -z "$dmg" ]; then
  wt="$REPO/.tmp/release-$sha8"
  [ -d "$wt" ] || git -C "$REPO" worktree add -q --detach "$wt" "$sha" >&2 || fail "could not create $wt"
  (cd "$wt" && sh scripts/clean-build-android.sh >&2) || fail "Android build failed"
  (cd "$wt" && sh scripts/clean-build-mac-server.sh >&2) || fail "Mac server build failed"
  (cd "$wt" && sh scripts/clean-build-mac.sh >&2) || fail "Mac desktop build failed"
  mkdir -p "$out"
  cp "$wt"/release/*.apk "$wt"/release/*.dmg "$out"/ || fail "build outputs missing in $wt/release"
  git -C "$REPO" worktree remove --force "$wt" >&2 || true
  apk="$(ls "$out"/*.apk | head -1)"
  dmg="$(ls "$out"/*.dmg | head -1)"
fi
server="$("$JUSCODE" --version 2>/dev/null | sed 's/^[^ ]* v//')"
printf '{"sha": "%s", "apk": "%s", "dmg": "%s", "mac_server": "%s"}\n' "$sha" "$apk" "$dmg" "$server" > "$OUT_DIR/release.json"
completed '{}'
