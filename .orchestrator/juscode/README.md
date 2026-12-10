# juscode-release

The JusCode upstream sync and release as an [orchestrator](https://github.com/ugudlado/orchestrator)
workflow. [CLEAN.md](../../CLEAN.md) explains each part; this pack runs them in order.

Ask your agent to "run workflow juscode-release from pack `.orchestrator/juscode`" (the
`orchestrate` skill drives it). Run it on the Mac: it builds the Android and macOS apps there
and reaches the VPS over SSH.

1. `check-upstream` counts new upstream commits; with none it goes straight to the report.
2. `summarize-upstream` writes what changed upstream and what matters to JusCode.
3. `prepare-sync` makes a worktree in `.tmp/sync-<slug>`.
4. `upstream-sync` (agent) rebases, keeps every `juscode:` gate, reviews the guard, runs the
   typecheck, the fork's tests and the strict rename. It never pushes.
5. `security-audit` (a second model) checks every upstream change for data leaving the
   machine. LLM providers and your own servers are allowed; anything else is a leak, and it
   goes back to `upstream-sync` to be gated.
6. Gate `push-signoff`: you read the summary, the audit and the sync report.
7. `push-main`, `release-vps` (server and web app, release, VPS install), `build-mac`
   (APK, headless server, desktop DMG into `~/Downloads/JusCode/<sha>/`), `upload-apk`.
8. Gate `install-signoff`, then `install-windows` (agent) starts the build and install on the
   Windows PC `spidey` through JusCode's linked environment (skipped if it is offline),
   `install-mac` replaces JusCode.app and restarts the service a
   minute later, and `release-report` sums it up.

Every exec step is safe to re-run: it checks what is already done first.
