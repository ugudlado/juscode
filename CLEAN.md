# JusCode

JusCode is a private fork of [T3 Code](https://github.com/pingdotgg/t3code) (MIT) with every call home
switched off, kept in step with upstream every day.

## What is off

All gates live in [`packages/shared/src/cleanBuild.ts`](./packages/shared/src/cleanBuild.ts). Each
is ANDed into upstream's own switch where the feature starts, so no environment variable, setting,
managed policy or build value can turn it back on. Every patch carries a `juscode:` comment.

| Upstream sends                                                                           | Where                        | Patched in                                                                      |
| ---------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- |
| Product analytics to PostHog through `ingest.t3.codes`                                   | server                       | `apps/server/src/telemetry/AnalyticsService.ts`                                 |
| Hashed OpenAI and Claude account ids read from `~/.codex/auth.json` and `~/.claude.json` | server                       | `apps/server/src/telemetry/Identify.ts`                                         |
| Relay connection traces to Axiom                                                         | server, web, desktop, mobile | `packages/shared/src/relayTracing.ts`, `packages/shared/src/otelEnvironment.ts` |
| Mobile crash reports and startup timings to Axiom                                        | mobile                       | `apps/mobile/src/features/observability/observe.ts`                             |
| Over-the-air JS from upstream's Expo project                                             | mobile                       | `apps/mobile/app.config.ts`                                                     |
| Upstream releases through `t3 update` and the installer                                  | server, installer            | `packages/shared/src/cliRelease.ts`, `scripts/install.sh`                       |

Also gated off:

- **T3 Connect** (relay at `*.t3.codes`, Clerk sign-in, push through the relay), even if a relay
  URL or Clerk key is set at build or run time. Connect clients over the LAN or Tailscale.
- **Desktop auto-update**: builds carry no update feed.
- **Upstream's model manifest** from `raw.githubusercontent.com/pingdotgg`; the copy bundled with
  each build is used. Delete `model-manifest.json` in the T3 state dir once if an older build cached one.
- **Favicons**: no Google favicon proxy and no `/favicon.ico` fetch from each site an agent visited.
- **Remote images in chat and PR markdown** load only from GitHub and the tailnet (`*.ts.net`),
  so a link in agent output cannot act as a tracking pixel.
- **Triage and npm release lookups**, which go to upstream's repo and npm package. The in-app entry
  is hidden; `t3 triage` still runs if you type it.
- **Android app links** for `app.t3.codes`, which Android would verify against upstream at install.
- **Upstream's hosted web app** (`app.t3.codes`). Pairing links and QR codes name the server
  being paired (`https://<server>/pair#token=`), and shared thread and prompt links open your own
  server at `APP_URL` in `cleanBuild.ts` (the VPS on the tailnet). Change it there if that moves.

Still on: the agents and their own vendors (OpenAI, Anthropic, Google, Cursor, OpenCode and so on),
provider usage lookups with your own sign-in, GitHub, GitLab and Linear, the npm registry when an
agent CLI is installed or updated, the LiteLLM price table on GitHub for the Usage page, and things
you start yourself (theme search on open-vsx, speech-model downloads from Hugging Face). Agent
feedback stays off unless you turn it on in Settings > Labs.

## Keeping it clean

- **Name and logo:** [`scripts/juscode-brand.mjs`](./scripts/juscode-brand.mjs) runs in every
  build script just before building. It replaces "T3 Code" with "JusCode" in shipped text, swaps
  the T3 mark for JC, copies the icons from `branding/juscode/files`, and re-keys the translation
  catalogs so other languages still match. It undoes all of this afterwards, so the source stays
  upstream's and daily rebases do not conflict. Redraw the icons with `branding/juscode/render.sh`
  (Montserrat Bold glyphs in `branding/juscode/src`). The `t3` command, the `t3code://` link
  scheme, the macOS bundle id and the data folders stay upstream's so data, links and permissions
  carry over. It also drops the "Beta" label. `--strict` fails when upstream moved text it relies
  on, and `check <dir>` fails when built output still says "T3 Code".
- [`scripts/clean-guard.mjs`](./scripts/clean-guard.mjs) checks the gates, checks that every patch
  survived and is still used, and fails on any new or moved reference to a telemetry SDK, an
  analytics or tracing host, or another tool's login file, and on any network host not yet in
  `scripts/clean-guard.hosts.json`. Accept reviewed, safe ones with `node scripts/clean-guard.mjs --update`.
- [`scripts/clean-vps-sync.sh`](./scripts/clean-vps-sync.sh) runs daily from cron on the Linux build
  host. It restarts itself from the newest fork commit, rebases onto upstream, runs the guard, a
  typecheck, the fork's tests and a strict rename, pushes, builds the linux-x64 server, publishes
  release `v<version>` and installs it there. A conflict or a failed check pushes nothing and
  opens an issue, or comments on the one already open.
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

- **Linux server:** `scripts/clean-update-server.sh` (needs `gh` with access to this repo) installs
  the newest release and repoints the `t3 service` at it. Use it for updates too; the in-app
  "Update server" button cannot reach a private repo.
- **Android:** `scripts/clean-build-android.sh --upload --send <tailscale-device>` builds and signs
  the APK, attaches it to the newest release and sends it to the phone with Taildrop. The app is
  called JusCode (`com.ugudlado.juscode`), so it installs beside the Play Store T3 Code. Install
  later builds over it; they are signed with the same key (`~/.config/juscode`, password in the
  Keychain as `juscode-android-keystore`). Back that key up: losing it means uninstalling to update.
- **macOS:** `scripts/clean-build-mac.sh`, then copy the app from the DMG to /Applications and run
  `xattr -dr com.apple.quarantine /Applications/JusCode.app`. It replaces the Homebrew cask app
  (T3 Code (Beta).app; same bundle id, so delete that one) and keeps your threads (both use `~/.t3`).
  Uninstall the cask so Homebrew does not reinstall upstream.

## Working on the fork

`main` is upstream plus the fork's commits on top, rebased daily. To change a gate or add one, edit
`cleanBuild.ts`, gate the feature at its entry point with a `juscode:` comment, add the file to
`PATCHES` in `clean-guard.mjs`, and add a test to one of the clean test files.
