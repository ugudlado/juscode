#!/usr/bin/env bash
# Attach the APK to the release the VPS published; phones install it from there.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
apk="$(field "$OUT_DIR/release.json" apk)"
tag="$(field "$OUT_DIR/vps-release.json" tag)"
gh release upload "$tag" "$apk" -R "$FORK" --clobber >&2 || fail "gh release upload to $tag failed"
completed '{"uploaded": true}'
