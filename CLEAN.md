# t3code-clean

A private fork of [T3 Code](https://github.com/pingdotgg/t3code) (MIT) with every call home
switched off, kept in step with upstream every day.

## What is off

All gates live in [`packages/shared/src/cleanBuild.ts`](./packages/shared/src/cleanBuild.ts). Each
is ANDed into upstream's own switch where the feature starts, so no environment variable, setting,
managed policy or build value can turn it back on. Every patch carries a `t3code-clean:` comment.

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

- [`scripts/clean-guard.mjs`](./scripts/clean-guard.mjs) checks the gates, checks that every patch
  survived, and fails on any new or moved reference to a telemetry SDK, an analytics or tracing
  host, or another tool's login file. Accept a reviewed, safe reference with
  `node scripts/clean-guard.mjs --update`.
- [`clean-sync.yml`](./.github/workflows/clean-sync.yml) runs daily: rebase onto upstream, guard,
  clean tests, push, turn off upstream's workflows, start a build. A conflict or a failed guard
  opens an issue and pushes nothing. It needs the `SYNC_TOKEN` secret.
- [`clean-build.yml`](./.github/workflows/clean-build.yml) builds the Linux server archive and a
  signed Android APK and publishes them as release `v<version>`.

Tests that assert upstream's telemetry is sent are skipped with a `t3code-clean:` comment.
`apps/server/src/telemetry/clean.test.ts` and `packages/shared/src/cleanBuild.test.ts` prove
nothing is sent even when every switch says yes.

## Install

- **Linux server:** `scripts/clean-update-server.sh` (needs `gh` with access to this repo). It
  installs the newest release and repoints the `t3 service` at it. Use it for updates too; the
  in-app "Update server" button cannot reach a private repo.
- **Android:** download the APK from the newest release and install it. It uses upstream's package
  name, so uninstall the Play Store T3 Code first. Updates: install the next APK over it (same
  signing key).
- **macOS:** `scripts/clean-build-mac.sh`, then copy the app from the DMG to /Applications and run
  `xattr -dr com.apple.quarantine "/Applications/T3 Code.app"`. It replaces the Homebrew cask app and
  keeps your threads (both use `~/.t3`). Uninstall the cask so Homebrew does not reinstall upstream.

## Working on the fork

`main` is upstream plus the fork's commits on top, rebased daily. To change a gate or add one, edit
`cleanBuild.ts`, gate the feature at its entry point with a `t3code-clean:` comment, add the file to
`PATCHES` in `clean-guard.mjs`, and add a test to one of the clean test files.
