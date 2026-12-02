# Setup notes

Decisions about juscode's tooling and checks, the upkeep log, and gaps that are known but not yet fixed. Newest first.

## 2026-12-02: agent docs

- `AGENTS.md` (repo facts plus the synced shared rules, the only agent instruction file) and this file follow Hawkeye's agent-files standard; `.tmp/` is git-ignored for worktrees. `CLAUDE.md` was deleted (it only pointed at `AGENTS.md`).
- `AGENTS.md` was upstream's file (161 lines of its own part). Upstream's product principles, "note from Theo", documentation policy and internal-docs table moved verbatim to `docs/upstream-agent-guide.md`, and the repo facts (Commands, Read before you change, Rules) were added, so it is under 150 lines. Cost: upstream edits to `AGENTS.md` will conflict in the weekly rebase; resolve by keeping the fork's version and copying any new upstream text into the guide.
- `docs/architecture.md` is a map over upstream's `docs/internals/01_architecture.md` (kept in place so upstream links and rebases don't break). `PRODUCT.md` is new.
- Skills installed per repo (`skills-lock.json` is new here, committed); none had a dead source.

## Known gaps (not filled on purpose)

- No hosted CI: every workflow is disabled on the repo (Actions unavailable), so checks are local (`clean-guard`, typecheck on the Mac, the fork's clean tests, `check:changed`).
- Upstream's own tests of the behaviour the fork turns off fail in a full run; the sync runs only the fork's tests.
- The VPS cannot run the full typecheck (out of memory).
