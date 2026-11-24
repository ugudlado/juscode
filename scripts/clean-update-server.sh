#!/bin/sh
# juscode: install or update the server on a Linux machine from the fork's releases.
#
#   scripts/clean-update-server.sh            newest release
#   scripts/clean-update-server.sh v0.1.12-clean.4
#
# Needs `gh` signed in with read access to the fork (it is private, so plain downloads
# and the in-app "Update server" button cannot reach it). Downloads the archive and its
# checksums into a local mirror, runs the fork's install.sh against that mirror, then
# repoints the background service at the new version if one is installed.
set -eu

repo="ugudlado/juscode"
tag="${1:-$(gh release list -R "$repo" --exclude-drafts --limit 1 --json tagName -q '.[0].tagName')}"
[ -n "$tag" ] || { echo "No release found in $repo." >&2; exit 1; }
version="${tag#v}"

case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  *) echo "Only linux-x64 is built for now (this machine is $(uname -m))." >&2; exit 1 ;;
esac

# install.sh expects HTTP status codes, so serve the local mirror over loopback HTTP.
serve_mirror() {
  port="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
  python3 -m http.server "$port" --bind 127.0.0.1 --directory "$1" >/dev/null 2>&1 &
  mirror_pid=$!
  sleep 1
  base_url="http://127.0.0.1:${port}"
}

mirror="$(mktemp -d)"
trap 'kill "${mirror_pid:-}" 2>/dev/null; rm -rf "$mirror"' EXIT
mkdir -p "$mirror/$tag"
gh release download "$tag" -R "$repo" -D "$mirror/$tag" -p "t3-*-linux-${arch}.tar.gz" -p SHA256SUMS
gh api "repos/$repo/contents/scripts/install.sh?ref=$tag" -H "Accept: application/vnd.github.raw" > "$mirror/install.sh"

serve_mirror "$mirror"
T3CODE_RELEASE_BASE_URL="$base_url" T3CODE_VERSION="$version" sh "$mirror/install.sh"
kill "$mirror_pid" 2>/dev/null || true

bin="${T3CODE_INSTALL_BIN_DIR:-$HOME/.local/bin}"
t3="$bin/t3"
if systemctl --user cat t3code.service >/dev/null 2>&1; then
  "$t3" service install
  "$t3" service restart
fi
# The command is `juscode`; install.sh names it upstream's `t3`.
mv -f "$t3" "$bin/juscode"
"$bin/juscode" --version
