#!/bin/sh
# The source updater on already-installed Macs predates microphone support.
set -eu
if [ -n "${ANCHE_LOCAL_BUILD:-}" ]; then
  bundle=build/stable-macos-arm64/Anche.app/Contents
  test -x "$bundle/Resources/app/recorder"
  /usr/bin/plutil -replace NSMicrophoneUsageDescription -string 'Record your spoken answer for transcription on this Mac.' "$bundle/Info.plist"
fi
