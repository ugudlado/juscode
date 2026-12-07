#!/usr/bin/env bash
# How far upstream/main is ahead of the fork's main.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
git -C "$REPO" fetch -q --no-tags origin main || fail "git fetch origin failed"
git -C "$REPO" fetch -q --no-tags upstream main || fail "git fetch upstream failed"
origin="$(git -C "$REPO" rev-parse origin/main)"
upstream="$(git -C "$REPO" rev-parse upstream/main)"
behind="$(git -C "$REPO" rev-list --count origin/main..upstream/main)"
up_to_date=false; [ "$behind" = 0 ] && up_to_date=true
printf '{"origin_sha": "%s", "upstream_sha": "%s", "behind": %s}\n' "$origin" "$upstream" "$behind" > "$OUT_DIR/upstream.json"
completed "{\"behind\": $behind, \"up_to_date\": $up_to_date}"
