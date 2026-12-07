# Setup notes

Decisions about juscode's tooling and checks, the upkeep log, and gaps that are known but not yet fixed. Newest first.

## 2026-12-02: agent docs

- `AGENTS.md` and this file follow Hawkeye's agent-files standard; `.tmp/` is git-ignored for worktrees.
- `AGENTS.md` is upstream's file, so upstream's text is kept verbatim and the fork's parts (Commands, Read before you change, Rules, the contradictions with upstream) are appended inside the `## This fork` section at the end, followed by the synced shared rules. Any other layout would conflict in the weekly rebase, which breaks the weekly sync (see `CLEAN.md`). Where upstream says "CI owns the full suite" the fork has no hosted CI, and upstream's worktree placement loses to the shared `.tmp/` rule; both are noted in that section.
- `CLAUDE.md` is kept (`@AGENTS.md`) on purpose, for the same reason: it is upstream's file and deleting it would conflict. Hawkeye's agent-files audit flags it; that gap is accepted.
- `docs/architecture.md` is a map over upstream's `docs/internals/01_architecture.md` (kept in place so upstream links and rebases don't break). `PRODUCT.md` is new.
- Skills installed per repo (`skills-lock.json` is new here, committed); none had a dead source.

## Known gaps (not filled on purpose)

- `AGENTS.md` is over 150 lines (195 lines before the shared block, mostly upstream's text) and `CLAUDE.md` still exists. Both are deliberate: they are upstream's files and editing or deleting them conflicts in the weekly rebase. The agent-files audit reports "AGENTS.md is long" and the CLAUDE.md gap; accepted.
- No hosted CI: every workflow is disabled on the repo (Actions unavailable), so checks are local (`clean-guard`, typecheck on the Mac, the fork's clean tests, `check:changed`).
- Upstream's own tests of the behaviour the fork turns off fail in a full run; the sync runs only the fork's tests.
- The VPS cannot run the full typecheck (out of memory).
