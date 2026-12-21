#!/bin/sh
# Copies Pagewright out of a macOS DMG, opens it and checks that its window appears and stays.
# mac-open-check.sh <dmg> <name>. Leaves a screenshot and the app's output in screens/.
set -eu
dmg=$1
name=$2
work=$(mktemp -d)
mkdir -p screens

hdiutil attach -readonly -nobrowse -mountpoint "$work/dmg" "$dmg" >/dev/null
cp -R "$work/dmg/Pagewright.app" "$work/"
hdiutil detach "$work/dmg" >/dev/null
# Records the signature instead of stopping, so the app is still tried when the check fails.
codesign --display --verbose=2 "$work/Pagewright.app" >"screens/$name-codesign.txt" 2>&1 || true
codesign --verify --deep --strict --verbose=2 "$work/Pagewright.app" >>"screens/$name-codesign.txt" 2>&1 ||
  echo "codesign check failed on $name (see $name-codesign.txt)" >&2

"$work/Pagewright.app/Contents/MacOS/pagewright" >"screens/$name.log" 2>&1 &
app=$!
sleep 20
screencapture -x "screens/$name.png" || true

if ! kill -0 "$app" 2>/dev/null; then
  echo "Pagewright quit on $name:" >&2
  cat "screens/$name.log" >&2
  exit 1
fi

# Counts the app's normal, on-screen windows; needs no screen recording permission.
cat >"$work/windows.swift" <<'SWIFT'
import CoreGraphics
let pid = Int(CommandLine.arguments[1])!
let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
let mine = all.filter { $0["kCGWindowOwnerPID"] as? Int == pid && $0["kCGWindowLayer"] as? Int == 0 }
for window in mine { print(window["kCGWindowBounds"] ?? "") }
SWIFT
windows=$(swift "$work/windows.swift" "$app")
kill "$app"
if [ -z "$windows" ]; then
  echo "No Pagewright window on $name" >&2
  exit 1
fi
echo "Pagewright opened on $name: $windows"
