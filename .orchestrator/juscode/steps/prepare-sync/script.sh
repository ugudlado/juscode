#!/usr/bin/env bash
# A worktree for the rebase, at the fork's main, inside the repo's .tmp/ (git-ignored).
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
origin="$(field "$OUT_DIR/upstream.json" origin_sha)"
slug="${ORCHESTRATOR_CHANGE_ID:-$(date +%Y%m%d)}"
path="$REPO/.tmp/sync-$slug"
branch="sync/upstream-$slug"
if [ ! -d "$path" ]; then
  if git -C "$REPO" rev-parse -q --verify "refs/heads/$branch" >/dev/null; then
    git -C "$REPO" worktree add -q "$path" "$branch" >&2 || fail "could not create worktree $path"
  else
    git -C "$REPO" worktree add -q -b "$branch" "$path" "$origin" >&2 || fail "could not create worktree $path"
  fi
fi
printf '{"path": "%s", "branch": "%s"}\n' "$path" "$branch" > "$OUT_DIR/sync-worktree.json"
completed "{\"worktree_path\": $(json "$path")}"
