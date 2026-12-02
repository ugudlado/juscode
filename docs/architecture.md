# JusCode: architecture

How JusCode is built. JusCode is T3 Code plus a thin layer of gates, so this page is the map and a pointer to the detailed upstream pages in [internals/](internals/); keep it short and update it in the PR that changes it.

## Overview

A vp (Vite+) monorepo. `apps/server` is the Node WebSocket server (Effect services, event-sourced orchestration, provider adapters, checkpointing); `apps/web` is the React/Vite UI; `apps/desktop` is the Electron shell that bundles the server runner; `apps/mobile` is React Native; `apps/marketing` is the site. Packages: `packages/contracts` (Effect/Schema wire contracts), `packages/shared`, `packages/client-runtime` (connection and domain state shared by web and mobile), the `provider-*` adapters, `source-control-*`, `secret-provider-*`, `ssh` and `tailscale`. Clients talk to a server over authenticated RPC; the server owns provider processes, terminals, Git and project files. Detail: [internals/01_architecture.md](internals/01_architecture.md) and [internals/00_glossary.md](internals/00_glossary.md).

## Layers and where code goes

- Wire changes go in `packages/contracts` so server, web, mobile and desktop follow; contracts carry no heavy runtime logic.
- Server features are Effect services (`Effect.fn("Service.operation")`) behind thin transport handlers ([internals/02_effect-services.md](internals/02_effect-services.md)). Orchestration is pure (`Orchestrator` decides events, `EventSink` commits them with projections and outbox in one transaction, `EffectWorker` runs side effects after commit).
- Provider-specific quirks stay in a provider adapter; orchestration and clients read capabilities, never provider names ([internals/03_providers.md](internals/03_providers.md)).
- Clients: shared connection logic in `packages/client-runtime`; mutations through `createEnvironmentRpcCommand`; UI primitives in `apps/web/src/components/ui` own their look.
- `.repos/` holds vendored read-only references; never edit or import them.
- The fork's layer: `packages/shared/src/cleanBuild.ts` (every gate), `juscode:` patches at the call sites listed in [CLEAN.md](../CLEAN.md), `scripts/clean-guard.mjs` (guard), `scripts/juscode-brand.mjs` (build-time rename), `scripts/clean-*.sh` (build, install and weekly sync). A new gate: edit `cleanBuild.ts`, gate the feature at its entry point, add it to `PATCHES` in the guard and add a test to a clean test file.

## Data

The server's durable state is SQLite in the T3 home (`~/.t3/userdata`, `statev2.sqlite`; upstream's folder names are kept so data and links carry over), plus secrets and `settings.json`. The event log keeps a bounded replay window; projections are the source of truth, and retained events must stay decodable across upgrades. Mobile and web keep client state in their own stores.

## Integrations

The agents' own vendors (OpenAI, Anthropic, Google, Cursor, OpenCode), GitHub, GitLab and Linear, the npm registry, the LiteLLM price table, and 1Password secret providers. Everything upstream sends home is gated off (list in [CLEAN.md](../CLEAN.md)). Remote access is by LAN or Tailscale; T3 Connect is off.

## Decisions

- Fork by patching, not rewriting: one or two lines per gate, all renaming at build time and undone afterwards, three commits (gates, rename, scripts), so the weekly rebase onto upstream conflicts rarely.
- Gates are ANDed into upstream's own switches, so no setting can re-enable a call home; the guard fails on any new telemetry SDK, host or login-file reference.
- The weekly sync runs on the Linux build host (cron), not in Actions, which is unavailable; it force-pushes `main`.
- Upstream's `AGENTS.md` guidance (principles, documentation policy, internal-docs table) stays in `AGENTS.md` itself, verbatim, so upstream edits rebase cleanly; the fork's parts are appended under `## This fork`.
