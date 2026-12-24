# JusCode

JusCode is a private fork of [T3 Code](https://github.com/pingdotgg/t3code) (MIT) with every call home
switched off, kept in step with upstream every week.

## What is off

All gates live in [`packages/shared/src/cleanBuild.ts`](./packages/shared/src/cleanBuild.ts). Each
is ANDed into upstream's own switch where the feature starts, so no environment variable, setting,
managed policy or build value can turn it back on. Every patch carries a `juscode:` comment.

| Upstream sends                                                                           | Where                        | Patched in                                                                      |
| ---------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- |
| Product analytics to PostHog through `ingest.t3.codes`                                   | server                       | `apps/server/src/telemetry/AnalyticsService.ts`                                 |
| Hashed OpenAI and Claude account ids read from `~/.codex/auth.json` and `~/.claude.json` | server                       | `apps/server/src/telemetry/AnalyticsService.ts`                                 |
| Relay connection traces to Axiom                                                         | server, web, desktop, mobile | `packages/shared/src/relayTracing.ts`, `packages/shared/src/otelEnvironment.ts` |
| Mobile crash reports and startup timings to Axiom                                        | mobile                       | `apps/mobile/src/features/observability/observe.ts`                             |
| Over-the-air JS from upstream's Expo project                                             | mobile                       | `apps/mobile/app.config.ts`                                                     |
| Upstream releases through `t3 update` and the installer                                  | server, installer            | `packages/shared/src/cliRelease.ts`, `scripts/install.sh`                       |

Also gated off:

- **T3 Connect** (relay at `*.t3.codes`, Clerk sign-in, push through the relay), even if a relay
  URL or Clerk key is set at build or run time. Connect clients over the LAN or Tailscale. A link
  that upstream T3 Code saved in the same T3 home is ignored too: the server's secret store reads
  the relay and tunnel secrets as missing (`apps/server/src/auth/ServerSecretStore.ts`), so no
  cloudflared tunnel starts and no thread activity is published.
- **Desktop auto-update**: builds carry no update feed.
- **Upstream's model manifest** from `raw.githubusercontent.com/pingdotgg`; the copy bundled with
  each build is used. Delete `model-manifest.json` in the T3 state dir once if an older build cached one.
- **Favicons**: no Google favicon proxy and no `/favicon.ico` fetch from each site an agent visited.
- **Remote images in chat and PR markdown** load only from GitHub and your own tailnet (the one
  `APP_URL` is on; another `*.ts.net` name can be a public Funnel), so a link in agent output
  cannot act as a tracking pixel. PR videos and code host media follow the same list on web
  (`apps/web/src/components/pullRequest/PullRequestMarkdown.tsx`; other hosts show a link), on
  mobile (`apps/mobile/src/features/pull-requests/pullRequestMediaSource.ts`) and on the server,
  which won't sign a media URL for another host (`apps/server/src/assets/AssetAccess.ts`), so a
  TanStack Source asset in a PR body stays a link.
  `apps/mobile-nitro` has no gates; it is safe only because the fork does not build it.
- **Tool and connector logos** go through the same host list
  (`packages/client-runtime/src/work-log/toolPresentation.ts`). Claude Code labels claude.ai
  connector tools with Google favicon URLs, which would tell Google each connector you use.
- **Triage and npm release lookups**, which go to upstream's repo and npm package. The in-app entry
  is hidden, and the server answers the release lookup with nothing whichever client asks;
  `t3 triage` still runs if you type it.
- **Agent CLI update checks** (`npm`/`pnpm`/`bun outdated`, `mise latest`, `brew` and `brew update`,
  `choco search`, the npm registry and the vendors' own release channels, including the lookups for
  app-managed Codex and Antigravity installs), which run every time the server starts. Updating a CLI from Settings
  still works; the app just doesn't say a new version exists (`PROVIDER_UPDATE_CHECK_ENABLED`).
  `clean-guard.mjs` fails on a server file that runs `checkForUpdate` or `refreshLatestVersionSource`
  without this gate.
- **Speech cleanup model**: upstream downloads a 27 MB tagger from `github.com/anomalyco/hex` on the
  first English dictation, unasked. Off; dictation keeps the word-list filler removal
  (`SPEECH_CLEANUP_MODEL_DOWNLOAD_ENABLED`, `apps/server/src/speech/cleanup/CleanupTagger.ts`).
- **Read-aloud runtime updates**: after an update bumps read-aloud's native runtime, upstream
  downloads the new one and its eSpeak data from `github.com/pingdotgg/audio.cpp` on the first
  playback, unasked. Off; an installed local voice shows as downloadable in Settings → Voice, and
  downloading it there fetches the runtime (`SPEECH_RUNTIME_AUTO_DOWNLOAD_ENABLED`,
  `apps/server/src/speech/LocalSpeechSynthesis.ts`). `clean-guard.mjs` counts `ensureRuntime(`
  callers and references to upstream's other `pingdotgg/` repos.
- **Mobile store prompts**: upstream checks the App Store (iTunes lookup) or Google Play's in-app
  update API every hour for a newer release and asks for a store rating. JusCode is in neither
  store; off, the app never asks, and Settings → About has no "Rate" row (`STORE_PROMPTS_ENABLED`,
  `packages/client-runtime/src/appStore.ts`, `apps/mobile/src/features/app-store/storeUpdate.ts`,
  the About screens of `apps/mobile` and `apps/mobile-nitro`).
- **GitHub star prompt**: upstream asks GitHub, with your account, whether you starred
  `pingdotgg/t3code` after a few prompts, then shows a toast asking for a star. Off; the app never
  checks or asks (`GITHUB_STAR_PROMPT_ENABLED`, `apps/web/src/components/GitHubStarPrompt.tsx`).
- **Upstream's installer and download links.** `scripts/install.ps1` installs the fork's
  releases, and the app's install, download and "report an issue" links point at this repo.
- **Android app links** for `app.t3.codes`, which Android would verify against upstream at install.
- **Upstream's hosted web app** (`app.t3.codes`). Pairing links and QR codes name the server
  being paired (`https://<server>/pair#token=`), and shared thread and prompt links open your own
  server at `APP_URL` in `cleanBuild.ts` (the VPS on the tailnet). Change it there if that moves.

Still on: the agents and their own vendors (OpenAI, Anthropic, Google, Cursor, OpenCode and so on),
provider usage lookups with your own sign-in, GitHub, GitLab and Linear, the npm registry when you
install or update an agent CLI, the LiteLLM price table on GitHub for the Usage page, and things
you start yourself (theme search on open-vsx, speech-model downloads from Hugging Face and
read-aloud's runtime from `github.com/pingdotgg/audio.cpp`). Agent
feedback reports (Settings > Maintenance, "When I ask" by default upstream) are saved locally
only: they are sent through the analytics service, which is gated off.

## Keeping it clean

- **Name and logo:** [`scripts/juscode-brand.mjs`](./scripts/juscode-brand.mjs) runs in every
  build script just before building. It replaces "T3 Code" with "JusCode" in shipped text, swaps
  the T3 mark for JC, copies the icons from `branding/juscode/files`, and re-keys the translation
  catalogs so other languages still match. It undoes all of this afterwards, so the source stays
  upstream's and weekly rebases do not conflict. Redraw the icons with `branding/juscode/render.sh`
  (Montserrat Bold glyphs in `branding/juscode/src`). The `t3` command, the `t3code://` link
  scheme, the macOS bundle id and the data folders stay upstream's so data, links and permissions
  carry over. It also drops the "Beta" label. `--strict` fails when upstream moved text it relies
  on, and `check <dir>` fails when built output still says "T3 Code".
- [`scripts/clean-guard.mjs`](./scripts/clean-guard.mjs) checks the gates, checks that every patch
  survived and is still used, and fails on any new or moved reference to a telemetry SDK, an
  analytics or tracing host, or another tool's login file, and on any network host not yet in
  `scripts/clean-guard.hosts.json`. It also counts, per file, references to upstream's repo, to
  hosts that matter even once accepted (npm, the GitHub API, `*.t3.codes`...) and request calls
  whose URL is built in code; fails on a dependency not in `scripts/clean-guard.deps.json`; fails if
  a fork build script names `apps/mobile-nitro`, which has no gates; and fails if upstream's remote
  task cache is installed on the machine (`vite.config.ts` also ignores its URL,
  `UPSTREAM_TASK_CACHE_ENABLED`). It scans `scripts/`, `infra/task-cache` and `apps/mobile-nitro/src`
  too, but not dependency versions, overrides or the lockfile. Accept reviewed, safe ones with
  `node scripts/clean-guard.mjs --update`.
- [`.orchestrator/juscode`](./.orchestrator/juscode/README.md) is the weekly sync and release, an
  orchestrator workflow that a JusCode scheduled task on the Mac starts every Sunday at 10:00 IST:
  an upstream summary, the rebase and checks, an independent audit for data leaving the machine,
  your approval, then the VPS release, the Android and macOS builds, and the Mac install after a
  second approval. Each run opens its own thread and waits there for your approvals.
- [`scripts/clean-vps-sync.sh`](./scripts/clean-vps-sync.sh) is the older unattended sync on the
  Linux build host, no longer on cron. It restarts itself from the newest fork commit, rebases
  onto upstream, runs the guard, a typecheck, the fork's tests and a strict rename, pushes, builds
  the linux-x64 server, publishes release `v<version>` and installs it there. A conflict or a
  failed check pushes nothing and opens an issue, or comments on the one already open. The
  workflow's `release-vps` step runs a copy of it without the rebase and the typecheck (both done on the Mac).
- The GitHub workflows (`clean-sync.yml`, `clean-build.yml`) do the same in Actions. They are
  turned off while Actions is unavailable on the account; re-enable them to move builds to CI.

Upstream's own tests of the behaviour the fork turns off are left untouched, so they fail when
the full suite runs; the sync runs only the fork's tests. `apps/server/src/telemetry/clean.test.ts`,
`clean-network.test.ts` and `packages/shared/src/cleanBuild.test.ts` prove nothing is sent even
when every switch says yes.

To keep upstream syncs small, the fork edits as few upstream lines as it can: one or two lines
per gate, no edits to upstream tests, and all renaming at build time. Keep it to three commits
(gates, rename, scripts) so an upstream change can stop a rebase at most once per file.

## Install

The command is `juscode` (upstream calls it `t3`; the install scripts rename it). The background
service keeps upstream's internal name (`t3code.service` on Linux, `com.t3tools.t3code.service`
on macOS) because upstream's server code looks for it by that name.

- **Linux server:** `scripts/clean-update-server.sh` (needs `gh` with access to this repo) installs
  the newest release and repoints the background service at it. The weekly release does this on
  the build host. The in-app "Update server" button cannot reach a private repo.
- **Windows, headless:** `scripts/clean-build-windows-server.ps1` builds the win32-x64 server
  from this checkout and installs it as `juscode` (`-Restart` also switches the background
  service over). Releases carry no Windows archive, so the weekly release's `install-windows`
  step runs this on the owner's PC through JusCode's linked environment.
- **macOS, headless:** `scripts/clean-build-mac-server.sh` builds the darwin-arm64 server and
  installs it as `juscode`. Run `juscode service install` once to start it at login. Then turn off
  **Settings > Local environment** in the desktop app and pair the app to the service, so the
  app is only a client and the server keeps running when the app quits.
- **macOS desktop app:** `scripts/clean-build-mac.sh`, then copy JusCode.app from the DMG to
  /Applications and run `xattr -dr com.apple.quarantine /Applications/JusCode.app`.
- **Android:** `scripts/clean-build-android.sh --upload` builds and signs the APK and attaches it
  to the newest release. The app is called JusCode (`com.ugudlado.juscode`), so it installs beside
  the Play Store T3 Code. Later builds install over it; they are signed with the same key
  (`~/.config/juscode`, password in the Keychain as `juscode-android-keystore`). Back that key up:
  losing it means uninstalling to update.

## Working on the fork

`main` is upstream plus the fork's commits on top, rebased weekly. To change a gate or add one, edit
`cleanBuild.ts`, gate the feature at its entry point with a `juscode:` comment, add the file to
`PATCHES` in `clean-guard.mjs`, and add a test to one of the clean test files.

## Upkeep notes for agents

- **Read this file first.** Upstream's [AGENTS.md](./AGENTS.md) still applies to code; this file
  covers what the fork adds. Keep fork notes here, not in upstream files, so syncs stay small.
- **`gh` defaults to upstream.** The `upstream` remote makes `gh` pick `pingdotgg/t3code`, so a bare
  `gh pr list` shows upstream's PRs. Pass `-R ugudlado/juscode` (or run
  `gh repo set-default ugudlado/juscode` once per checkout). The repo is a private copy, not a
  GitHub fork, so GitHub has no "Sync fork" button and `gh repo view` shows no parent.
- **No CI.** Every workflow, upstream's and `clean-*`, is disabled on the repo; Actions is
  unavailable on the account, and upstream's workflows need upstream's secrets and runners anyway.
  Leave them disabled. Check locally before pushing: `node scripts/clean-guard.mjs`, `vp run check`
  on the Mac (format, lint and types; the VPS runs out of memory on it) and the fork's clean tests.
- **The sync force-pushes `main`.** A checkout with an older `main` shows "ahead N, behind M" with
  older copies of the same `juscode:` commits. Check `git cherry -v origin/main main` and that
  nothing is uncommitted, then `git reset --hard origin/main`.
- **A failed sync stops the workflow in its thread** (or, from `clean-vps-sync.sh`, opens or
  comments on the "Upstream sync needs attention" issue). The usual stop is the guard: a new host or login-file reference that upstream added. Review it, gate it
  if it calls home, and accept it with `--update` only if it is inert.
- **Measure a sync without a checkout.** `git merge-tree --write-tree --name-only upstream/main
  origin/main` lists the files that conflict. To run the guard on the result, check the tree out
  into a temporary directory (`git read-tree` + `git checkout-index` with a scratch
  `GIT_INDEX_FILE`), `git init && git add -A` there, and run `node scripts/clean-guard.mjs`.
- **Fetch only upstream `main`.** The `upstream` remote is a `blob:none` partial clone; with the
  default refspec it fetches about 5,800 upstream branches and the connectivity check takes many
  minutes. Use `+refs/heads/main:refs/remotes/upstream/main` with `tagOpt --no-tags`.
