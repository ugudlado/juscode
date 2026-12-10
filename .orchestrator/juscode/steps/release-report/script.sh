#!/usr/bin/env bash
# One page on what this run did, from the artifacts the earlier steps left.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
python3 - "$OUT_DIR" > "$OUT_DIR/release-report.md" <<'PY'
import json, os, sys
d = sys.argv[1]
def load(name):
    p = os.path.join(d, name)
    return json.load(open(p)) if os.path.exists(p) else None
def load_loose(name):
    try:
        return load(name)
    except ValueError:
        return {"outcome": "unreadable", "reason": f"{name} is not valid JSON"}
up, sync, vps, rel, win = load("upstream.json"), load("sync.json"), load("vps-release.json"), load("release.json"), load_loose("windows.json")
print("# JusCode release\n")
if up["behind"] == 0:
    print(f"Already on the latest upstream ({up['upstream_sha'][:11]}). Nothing was built.")
    sys.exit()
print(f"- Upstream: {up['behind']} new commits, up to {up['upstream_sha'][:11]}")
if sync:
    print(f"- Fork main: {sync['sha'][:11]}")
    for key, label in (("conflicts", "Conflicts"), ("guard_accepted", "Guard accepted"), ("gated", "New gates"), ("fork_fixes", "Fork fixes")):
        for item in sync.get(key, []):
            print(f"- {label}: {item}")
if vps:
    print(f"- VPS (server + web app): {vps['version']}, {vps['url']}")
if rel:
    print(f"- Android APK: {rel['apk']}")
    print(f"- Mac desktop DMG: {rel['dmg']}")
    print(f"- Mac headless server built: {rel['mac_server']}")
if win:
    detail = win.get("link") or win.get("reason", "")
    print(f"- Windows PC (spidey): build {win.get('outcome', '?')}, {detail}")
audit = os.path.join(d, "security-audit.md")
if os.path.exists(audit):
    print(f"- Security audit: {open(audit).readline().strip()}")
summary = os.path.join(d, "upstream-summary.md")
if os.path.exists(summary):
    print("\n" + open(summary).read())
PY
completed '{}'
