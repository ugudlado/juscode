#!/usr/bin/env bash
# Force-push the rebased fork over main, only if main is still what the run started from.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
old="$(field "$OUT_DIR/upstream.json" origin_sha)"
sha="$(field "$OUT_DIR/sync.json" sha)"
wt="$(field "$OUT_DIR/sync-worktree.json" path)"
git -C "$REPO" cat-file -e "$sha^{commit}" || fail "sync sha $sha not found"
git -C "$REPO" fetch -q --no-tags origin main || fail "git fetch origin failed"
if [ "$(git -C "$REPO" rev-parse origin/main)" != "$sha" ]; then
  git -C "$REPO" push -q --force-with-lease="main:$old" origin "$sha:main" >&2 ||
    fail "push refused: origin/main moved since the run started (was $old)"
  git -C "$REPO" fetch -q --no-tags origin main
fi
# Move the main checkout along only when it is clean and was exactly the old main.
if [ "$(git -C "$REPO" branch --show-current)" = main ] && [ "$(git -C "$REPO" rev-parse HEAD)" = "$old" ] &&
  [ -z "$(git -C "$REPO" status --porcelain)" ]; then
  git -C "$REPO" reset -q --hard "$sha"
fi
if [ -d "$wt" ]; then
  branch="$(git -C "$wt" branch --show-current)"
  git -C "$REPO" worktree remove --force "$wt" >&2 || true
  [ -n "$branch" ] && git -C "$REPO" branch -D "$branch" >/dev/null 2>&1 || true
fi
completed "{\"pushed_sha\": $(json "$sha")}"
