---
name: upstream-sync
description: "Rebase the JusCode fork onto upstream T3 Code, keep every juscode: gate, and run the fork's checks. Never pushes."
user-invocable: true
---

# Upstream sync

**Intent:** Leave a branch that is upstream's newest `main` plus the fork's commits, with
every call home still switched off and every fork check passing, ready for the owner to
approve and push.

## Verify

- The worktree in `{in.worktree}` is clean and its `HEAD` contains `upstream_sha` from
  `{in.upstream}`.
- `node scripts/clean-guard.mjs` prints `clean-guard: ok`.
- Typecheck, the fork's clean tests and `juscode-brand.mjs apply --strict` passed on the
  final `HEAD`, and `{out.sync}` records that `HEAD`.

## Instructions

Read `CLEAN.md` and the "This fork" part of `AGENTS.md` first. The latest upkeep facts are
in shared memory (basic-memory, `juscode/notes/juscode-fork.md`). Work only in the worktree
named in `{in.worktree}` (`path`, `branch`).

1. **Rebase.** `git fetch -q --no-tags origin main` and `upstream main`, then rebase the
   branch onto `upstream_sha` from `{in.upstream}`.
2. **Conflicts.** Keep every `juscode:` gate working. Where upstream rewrote the code a gate
   lived in, move the gate into upstream's new code rather than reviving the old file. If a
   fork change no longer has anything to attach to, take upstream's file and say so.
3. **Audit findings.** If `{in.audit}` exists, a security audit of an earlier attempt found
   data leaving the machine. Gate every finding it lists before anything else, as in step 4.
4. **Guard.** Run `node scripts/clean-guard.mjs` and review every finding in the source. A new
   call home gets a `juscode:` gate: a switch in `packages/shared/src/cleanBuild.ts` ANDed in
   at the entry point, the file added to `PATCHES` in `clean-guard.mjs`, and a test in a clean
   test file. Accept with `--update`, in its own commit, only what sends nothing to a server
   the user did not choose: LLM provider APIs, services the user configures with their own
   key or address, fixtures, comments, XML namespaces, local file reads.
5. **Checks.** Install with
   `PATH="$PWD/node_modules/.bin:$PATH" MISE_AQUA_GITHUB_ATTESTATIONS=false mise x node@<engines.node> pnpm@<packageManager> -- pnpm install --frozen-lockfile`
   (versions from `package.json`) and run each of these the same way:
   - `pnpm exec vp run check` (format, lint and types; upstream dropped `typecheck` in #53461)
   - `pnpm exec vp test run apps/server/src/telemetry/clean apps/server/src/telemetry/clean-network packages/shared/src/cleanBuild apps/web/src/components/settings/pairingUrls.juscode apps/web/src/components/pullRequest/PullRequestMarkdown.juscode apps/mobile/src/features/pull-requests/pullRequestMediaSource.juscode`
   - `node scripts/juscode-brand.mjs apply --strict`, then `node scripts/juscode-brand.mjs restore`.
     If apply fails, fix `scripts/juscode-brand.mjs` or `branding/juscode` (upstream moved an
     anchor, added a source folder to a translation catalog, or removed an asset). A failed
     apply can leave `branding/juscode/.applied`: delete it and `git checkout -- .` first.
6. **Commits.** Fork fixes go in commits titled `juscode: ...`, ending with a
   `Co-Authored-By` line for your model. Never edit upstream's tests or upstream's text in
   `AGENTS.md`. Leave the worktree clean.
7. **Memory.** Add a short dated section to `juscode/notes/juscode-fork.md` in basic-memory
   with any new gotcha.
8. **Write** `{out.sync}` as JSON: `sha` (final `HEAD`), `upstream_sha`, `conflicts`
   (`"file: how resolved"`), `guard_accepted` (`"finding: why it sends nothing"`), `gated`
   (new gates), `fork_fixes` (other fork commits), `checks` (`{"name": "result"}`). Write
   `{out.sync_report}` in plain words: the same facts, then anything the owner should know.

## Reporting

`verdict: ready` when every check passed. `verdict: await_input` when you cannot finish
safely (a conflict whose right resolution is a product decision, a check you cannot get to
pass): say exactly what you need in `{out.sync_report}`.

## Rules

- Never push, never build releases, never touch an installed app or service.
- Never weaken a gate or a guard rule to make a check pass.
