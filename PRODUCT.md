# JusCode: product

What JusCode is, who it's for and the rules it must keep. Facts are inferred from the repository ([CLEAN.md](CLEAN.md), the README) unless marked as confirmed by the owner.

## What it does

JusCode is a private fork of [T3 Code](https://github.com/pingdotgg/t3code) (MIT): a GUI for coding agents (Codex, Claude Code, Cursor, OpenCode, Grok, Antigravity, Kiro, Pi, Muse Code, fx and any ACP agent). A Node WebSocket server runs the agents on the owner's machine and serves web, desktop (Electron) and mobile (React Native) clients, so a thread started at a desk can be steered from a phone. The fork's one purpose is to keep that product while every call home to upstream (analytics, tracing, relay, over-the-air updates, release feeds) is switched off, and to stay in step with upstream every week. (Inferred.)

## Users

- **The owner (`ugudlado`)**: runs a private JusCode server on a VPS on his tailnet and on his Mac, and uses the desktop, web and Android clients (`com.ugudlado.juscode`). (Inferred.)
- **Agents** that work on this repo itself, often from inside JusCode.
- Upstream users are not users of this fork.

## Must

- Keep working like upstream: same threads, providers, remote access (LAN or Tailscale), git and worktree features, so weekly rebases stay small.
- Send nothing home: every gate in `packages/shared/src/cleanBuild.ts` stays on, nothing environment, setting, managed policy or build value can turn it back on, and `scripts/clean-guard.mjs` passes.
- Ship under its own name and identity: `juscode` command, JusCode branding applied at build time and undone afterwards, `APP_URL` pointing at the owner's server, Android signed with the owner's key.
- Stay performant and multi-surface (web, desktop, mobile), as upstream does.

## Must not

- Contact upstream services (PostHog, Axiom, Clerk, `*.t3.codes`, Expo OTA, upstream installers and update feeds) or read other tools' login files to identify the user.
- Load remote images from hosts other than GitHub and the tailnet, so agent output cannot act as a tracking pixel.
- Run the server against the live `~/.t3/userdata` while developing, or start a hosted web app for pairing (pairing links name the server being paired).
- Edit more upstream lines than a gate needs, or edit upstream tests.

## Not now

- Re-enabling T3 Connect, product analytics, desktop auto-update or upstream's hosted web app.
- Hosted CI: Actions is unavailable on the account, so all workflows stay disabled.
- Publishing the fork or contributing back through it (the repo is a private copy, not a GitHub fork).
