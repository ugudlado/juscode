---
name: install-windows
description: "Start the JusCode server build and install on the owner's Windows PC (spidey) through JusCode's linked environment."
user-invocable: true
---

# Build and install the server on spidey (Windows)

**Intent:** The owner's Windows PC, `spidey`, runs a JusCode server too. Releases carry no
Windows archive and the in-app "Update server" button cannot reach the private repo, so the
PC builds the release commit itself with `scripts/clean-build-windows-server.ps1`. SSH to
spidey does not work; JusCode's linked environment does. This step only starts the build
there (it takes a while) and never fails the release.

## Verify

- `{out.windows}` is JSON with `outcome` (`started` or `skipped`), `sha`, and either the
  delegated thread `link` or the `reason` it was skipped.
- The step itself always completes, whatever the outcome.

## Instructions

1. Read `sha` from `{in.sync}`.
2. Call JusCode's `t3_environment_links`. Find the link labelled `spidey`. If there is none,
   or it is not `reachable`, write `{"outcome": "skipped", "sha": ..., "reason": ...}` to
   `{out.windows}` and complete with `outcome: skipped`.
3. Call `orchestrator_capabilities` with spidey's `environmentId`, then `t3_project_list`
   with it, and take any project's `id` (the delegate needs one; it does not work in it).
4. Call `delegate_task` (mode `async`, role `implementation`) with `target.environmentId`,
   `target.projectId`, provider `claudeAgent` and its strongest Claude model, titled
   `JusCode <short sha> server on spidey`, and this task (fill in the sha):

   > Update this Windows PC's JusCode server to commit <sha> of ugudlado/juscode.
   > The checkout is `D:\code\juscode` (use `gh -R ugudlado/juscode`; its `upstream` remote
   > is pingdotgg/t3code). BEFORE fetching, check it is safe to move: `git status --porcelain`
   > must be empty and `git rev-list origin/main..HEAD` must print nothing (HEAD at or behind
   > the last-fetched origin/main). If either fails, stop and report. The fork's `main` is
   > rebased and force-pushed weekly, so after a fetch the old commits always look
   > unpushed; that is expected. Then `git fetch origin main`, `git checkout main` and
   > `git reset --hard <sha>`.
   > Then run `powershell -ExecutionPolicy Bypass -File scripts\clean-build-windows-server.ps1 -Restart -RestartDelaySeconds 90`.
   > The build takes 15 to 30 minutes: run it in the background (or with the longest
   > timeout your shell tool allows) and poll until it exits; a killed build leaves the
   > checkout branded. Report its last lines. The service restarts 90 seconds after the
   > script ends, which ends you too, so report and end your turn right after it exits.
   > If the build fails, report the failing step and its output; push nothing.

5. Write `{"outcome": "started", "sha": ..., "link": <the link delegate_task returned>}` to
   `{out.windows}` and complete with `outcome: started`. Do not wait for the build.

## Rules

- Always report the step as completed: anything that goes wrong is `outcome: skipped`
  with a reason, never a failed step. A failure here would block `install-mac`.
- Do not use SSH, and do not start more than one delegate.
