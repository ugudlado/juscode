# Setup notes

Decisions about juscode's tooling and checks, the upkeep log, and gaps that are known but not yet fixed. Newest first.

## 2026-12-04: CI on the self-hosted runner

- Added `.github/workflows/clean-ci.yml` on `runs-on: [self-hosted, gamada]` (Actions is on now): job `checks` runs `node scripts/clean-guard.mjs`, `vp run lint` and the fork's four clean test files (the same list as `scripts/clean-vps-sync.sh`); job `typecheck` runs `vp run -r --concurrency-limit 1 typecheck` (one package at a time, the full run is memory-hungry). Toolchain is `voidzero-dev/setup-vp` (SHA-pinned) plus `vp install`, as upstream's `setup-ci-deps`, minus its caches and the maintainer task-cache secret. No secrets, `contents: read` only.
- The file is named `clean-*` on purpose: `clean-sync.yml` disables every workflow whose file name doesn't start with `clean-`, and upstream has no such file, so the daily rebase can't conflict on it. No upstream workflow was edited.
- Left out: `fmt:check` (fails on `main` today for `AGENTS.md` and `apps/server/src/telemetry/AnalyticsService.ts`; fix those, then add it), `knip:check` and `i18n:check` (not run locally), upstream's wider test suites (fail by design), and all desktop, mobile, e2e, browser and release jobs.
- `clean-sync.yml`'s "Clean tests" step lists more test files than the VPS script, including upstream tests that fail by design; fix that before re-enabling the sync.

## 2026-12-02: agent docs

- `AGENTS.md` and this file follow Hawkeye's agent-files standard; `.tmp/` is git-ignored for worktrees.
- `AGENTS.md` is upstream's file, so upstream's text is kept verbatim and the fork's parts (Commands, Read before you change, Rules, the contradictions with upstream) are appended inside the `## This fork` section at the end, followed by the synced shared rules. Any other layout would conflict in the weekly rebase, which breaks the cron sync (see `CLEAN.md`). Where upstream says "CI owns the full suite" the fork has no hosted CI, and upstream's worktree placement loses to the shared `.tmp/` rule; both are noted in that section.
- `CLAUDE.md` is kept (`@AGENTS.md`) on purpose, for the same reason: it is upstream's file and deleting it would conflict. Hawkeye's agent-files audit flags it; that gap is accepted.
- `docs/architecture.md` is a map over upstream's `docs/internals/01_architecture.md` (kept in place so upstream links and rebases don't break). `PRODUCT.md` is new.
- Skills installed per repo (`skills-lock.json` is new here, committed); none had a dead source.

## Known gaps (not filled on purpose)

- `AGENTS.md` is over 150 lines (195 lines before the shared block, mostly upstream's text) and `CLAUDE.md` still exists. Both are deliberate: they are upstream's files and editing or deleting them conflicts in the weekly rebase. The agent-files audit reports "AGENTS.md is long" and the CLAUDE.md gap; accepted.
- CI is only `clean-ci.yml` (see 2026-12-04); every upstream workflow stays disabled, so the rest is local (`check:changed`, format, knip).
- Upstream's own tests of the behaviour the fork turns off fail in a full run; the sync runs only the fork's tests.
- The VPS cannot run the full typecheck (out of memory).
