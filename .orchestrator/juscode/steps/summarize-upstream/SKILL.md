---
name: summarize-upstream
description: "Summarize what upstream T3 Code changed since the fork's last sync, for the JusCode owner."
user-invocable: true
---

# Summarize upstream changes

**Intent:** Tell the owner of JusCode, in plain words, what is new upstream since the
fork's last sync and which of it matters to them, before anything is rebased.

## Verify

- `{out.summary}` exists and starts with the commit range and counts.
- Every feature named cites its PR number from the commit title.
- Nothing is claimed as tested; the summary says it comes from commit titles and diffs.

## Instructions

1. Read `{in.upstream}` for `origin_sha` and `upstream_sha`. Work in the main checkout
   (`git rev-parse --show-toplevel` of this pack); read only, change nothing.
2. The range is `$(git merge-base origin_sha upstream_sha)..upstream_sha`. Count commits by
   conventional type (`feat`, `perf`, `fix`, other) with `git log --format=%s`.
3. Read every `feat` and `perf` title, and any `fix` whose title names data loss, security,
   auth, sync, crash or migration. Open a commit's diff only when the title is unclear.
4. Write `{out.summary}`:
   - First line: the range (short shas), the date span, and the counts.
   - `## New features`, grouped by area (chat and threads, agents and MCP, environments and
     remote, mobile, desktop, settings), one line each: what a user can now do, `(#PR)`.
   - `## Performance`, the few changes a user would feel, with numbers when the title has them.
   - `## Worth knowing`: changes that touch areas the fork gates (analytics, telemetry,
     T3 Connect and the relay, update checks, hosted web app, crash reporting, remote
     images and favicons, installers), new network features, new database migrations, and
     anything that changes how the app is installed or run.
   - `## Off in JusCode`: features that depend on something the fork switches off (read
     CLEAN.md's table) and so will not work here.
5. Keep it short: at most about 40 lines. Plain words, no internal jargon.

## Rules

- Read-only. Do not fetch, rebase or edit anything.
- Do not invent features; every line comes from a commit in the range.
