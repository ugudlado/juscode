---
name: security-audit
description: "Audit every upstream change brought into JusCode for telemetry or any data sent to a server the user did not choose."
user-invocable: true
---

# Security audit of the upstream sync

**Intent:** Before the fork's `main` moves, confirm that nothing in the new upstream code
sends data to a server the user did not choose. JusCode's promise: no telemetry, no
analytics, no calls home. LLM providers and the user's own servers are fine; nothing else is.

You are an independent reviewer. Do not trust the sync report's conclusions; check the code.

## Verify

- `{out.audit}` lists every outbound network path the new upstream code adds or changes,
  each with file:line, destination, what data it carries, when it runs, and a decision.
- Each `allowed` decision names which allowed class it falls in.
- Each `leak` names the entry point where a gate belongs.

## Instructions

1. Read `CLEAN.md` (what the fork switches off and why) and `packages/shared/src/cleanBuild.ts`
   (the switches). Read `{in.upstream}` and `{in.sync}`; the rebased tree is at `path` in
   `{in.worktree}`. Change nothing there.
2. The new upstream code is `$(git merge-base origin_sha upstream_sha)..upstream_sha`. List the
   files it changes in `apps/server`, `apps/web`, `apps/desktop`, `apps/mobile*`, `packages/`
   and `scripts/` (skip tests, translations and docs).
3. In that diff, find every way data can leave the machine:
   - HTTP and WebSocket clients (`fetch`, `HttpClient`, axios, `XMLHttpRequest`, `WebSocket`,
     `EventSource`), DNS lookups, `navigator.sendBeacon`, child processes running `curl`,
     `npm`, `gh` or similar, native modules and SDKs.
   - URLs and hostnames, including ones built from parts or read from build-time constants.
   - Analytics, telemetry, metrics, tracing (OTLP), crash and error reporting, feature flags,
     remote config, update and version checks, install or device ids.
   - Remote images, favicons, fonts and CDN assets the UI loads; links that load on render.
   - Reads of login or credential files whose contents could be sent anywhere.
4. For each, decide:
   - **allowed**: the user's LLM or agent providers (their APIs and CLIs), services the user
     configures with their own key or address (speech, MCP servers they add, their git host
     or tracker), the user's own JusCode servers, localhost and the tailnet. Also inert text:
     comments, XML namespaces, fixtures, docs links shown but never fetched.
   - **gated**: an existing `juscode:` switch blocks it; name the switch.
   - **leak**: anything else, including upstream's own services (`*.t3.codes`, `t3.sh`,
     relay, PostHog, Axiom or any analytics or crash vendor), CDNs and third-party favicon
     or image services, and update checks to upstream or npm. Give the entry point where a
     gate belongs.
5. Run `node scripts/clean-guard.mjs` in the worktree and note anything it misses that you
   found, so the guard can learn it.
6. Write `{out.audit}`: a verdict line, then a table of every path found (file:line,
   destination, data, trigger, decision, reason), then `## Guard gaps`.

## Reporting

`verdict: pass` when there is no `leak`. `verdict: needs_work` when there is at least one;
the sync step gets this audit and gates each leak, then you audit again.

## Rules

- When unsure whether a destination is the user's own choice, treat it as a leak and say why.
- Read-only: do not edit the worktree or any gate yourself.
