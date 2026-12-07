#!/usr/bin/env bash
# Replace JusCode.app (the old one goes to the Trash) and restart the background service.
# The app is only a client of the service, so quitting it does not stop the driver. The
# restart runs detached a minute later, so this step and the report can finish first.
. "$ORCHESTRATOR_STEP_DIR/../../lib/common.sh"
dmg="$(field "$OUT_DIR/release.json" dmg)"
want="$(basename "$dmg" | sed -E 's/^JusCode-(.*)-arm64\.dmg$/\1/')"
have="$(defaults read /Applications/JusCode.app/Contents/Info CFBundleShortVersionString 2>/dev/null || true)"
if [ "$have" != "$want" ]; then
  osascript -e 'quit app "JusCode"' >/dev/null 2>&1 || true
  i=0; while pgrep -x JusCode >/dev/null && [ $i -lt 30 ]; do sleep 1; i=$((i + 1)); done
  pgrep -x JusCode >/dev/null && fail "JusCode.app did not quit"
  mnt="$(hdiutil attach -nobrowse -readonly "$dmg" | awk -F'\t' '/\/Volumes\//{print $NF}' | tail -1)"
  [ -d "$mnt/JusCode.app" ] || fail "no JusCode.app in $dmg"
  [ -d /Applications/JusCode.app ] && mv /Applications/JusCode.app "$HOME/.Trash/JusCode-$have-$(date +%s).app"
  cp -R "$mnt/JusCode.app" /Applications/ || fail "copy to /Applications failed"
  hdiutil detach "$mnt" -quiet || true
  xattr -dr com.apple.quarantine /Applications/JusCode.app
  open -a /Applications/JusCode.app || true
fi
app="$(defaults read /Applications/JusCode.app/Contents/Info CFBundleShortVersionString)"
installed="$("$JUSCODE" --version | sed 's/^[^ ]* v//')"
live="$(curl -s http://127.0.0.1:3773/.well-known/t3/environment | sed -nE 's/.*"serverVersion":"([^"]+)".*/\1/p')"
if [ "$live" = "$installed" ]; then
  service="running $live"
else
  nohup sh -c "sleep 60; '$JUSCODE' service install && '$JUSCODE' service restart" >/dev/null 2>&1 &
  service="restarting $live -> $installed in 60s"
fi
completed "{\"app_version\": $(json "$app"), \"service\": $(json "$service")}"
