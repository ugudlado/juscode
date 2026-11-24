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

The builds also leave out T3 Connect (they carry no Clerk or relay settings), and the desktop app
has no update feed. Connect clients over the LAN or Tailscale.

Still on, as upstream has them: calls you start yourself or that go to services you configured.
That covers the agents and their own vendors, provider usage lookups with your own sign-in, git
hosts and issue trackers, the model manifest and LiteLLM price table from GitHub, and agent
feedback, which is off unless you turn it on in Settings > Labs.

## Keeping it clean

- **Name:** the desktop app, web app and Android app are called JusCode. The `t3` command, the
  `t3code://` link scheme and the macOS bundle id stay upstream's so data, links and permissions carry over.
- [`scripts/clean-guard.mjs`](./scripts/clean-guard.mjs) checks the gates, checks that every patch
  survived, and fails on any new or moved reference to a telemetry SDK, an analytics or tracing
  host, or another tool's login file. Accept a reviewed, safe reference with
  `node scripts/clean-guard.mjs --update`.
- [`scripts/clean-vps-sync.sh`](./scripts/clean-vps-sync.sh) runs daily from cron on the Linux build
  host: rebase onto upstream, guard, clean tests, push, build the linux-x64 server, publish release
  `v<version>`, and install it there. A conflict or a failed check opens an issue and pushes nothing.
- The GitHub workflows (`clean-sync.yml`, `clean-build.yml`) do the same in Actions. They are
  turned off while Actions is unavailable on the account; re-enable them to move builds to CI.

Tests that assert upstream's telemetry is sent are skipped with a `quarantine: #1 juscode:` comment.
`apps/server/src/telemetry/clean.test.ts` and `packages/shared/src/cleanBuild.test.ts` prove
nothing is sent even when every switch says yes.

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
