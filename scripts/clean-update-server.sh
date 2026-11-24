#!/bin/sh
# t3code-clean: install or update the server on a Linux machine from the fork's releases.
#
#   scripts/clean-update-server.sh            newest release
#   scripts/clean-update-server.sh v0.1.12-clean.4
#
# Needs `gh` signed in with read access to the fork (it is private, so plain downloads
# and the in-app "Update server" button cannot reach it). Downloads the archive and its
# checksums into a local mirror, runs the fork's install.sh against that mirror, then
# repoints the background service at the new version if one is installed.
set -eu

repo="ugudlado/t3code-clean"
tag="${1:-$(gh release list -R "$repo" --exclude-drafts --limit 1 --json tagName -q '.[0].tagName')}"
[ -n "$tag" ] || { echo "No release found in $repo." >&2; exit 1; }
version="${tag#v}"

case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  *) echo "Only linux-x64 is built for now (this machine is $(uname -m))." >&2; exit 1 ;;
esac

mirror="$(mktemp -d)"
trap 'rm -rf "$mirror"' EXIT
mkdir -p "$mirror/$tag"
gh release download "$tag" -R "$repo" -D "$mirror/$tag" -p "t3-*-linux-${arch}.tar.gz" -p SHA256SUMS
gh api "repos/$repo/contents/scripts/install.sh?ref=$tag" -H "Accept: application/vnd.github.raw" > "$mirror/install.sh"

T3CODE_RELEASE_BASE_URL="file://$mirror" T3CODE_VERSION="$version" sh "$mirror/install.sh"

t3="${T3CODE_INSTALL_BIN_DIR:-$HOME/.local/bin}/t3"
if systemctl --user cat t3code.service >/dev/null 2>&1; then
  "$t3" service install
  "$t3" service restart
fi
"$t3" --version
