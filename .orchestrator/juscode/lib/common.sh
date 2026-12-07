# Shared by this pack's exec steps. Sourced, never run.
set -uo pipefail
OUT_DIR="${ORCHESTRATOR_ARTIFACTS_DIR:?ORCHESTRATOR_ARTIFACTS_DIR required (driver must pass --artifacts-dir)}"
mkdir -p "$OUT_DIR"
STEP_DIR="${ORCHESTRATOR_STEP_DIR:?ORCHESTRATOR_STEP_DIR required}"
# The main checkout, even when the pack is read from a worktree of it.
REPO="$(dirname "$(git -C "$STEP_DIR" rev-parse --path-format=absolute --git-common-dir)")"
FORK=ugudlado/juscode
VPS=vmi3254961
JUSCODE="$HOME/.local/bin/juscode"
RELEASES="$HOME/Downloads/JusCode"
export MISE_AQUA_GITHUB_ATTESTATIONS=false JAVA_TOOL_OPTIONS=-Djava.net.preferIPv4Stack=true

json() { python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$1"; }
# Read a key from a JSON artifact: field <file> <key>
field() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$1" "$2"; }
completed() { printf '{"status": "completed", "outputs": %s}\n' "$1"; exit 0; }
fail() {
  echo "$1" >&2
  printf '{"status": "failed", "outputs": {"reason": %s}, "evidence": {"summary": %s}}\n' "$(json "$1")" "$(json "$1")"
  exit 1
}
