#!/bin/sh
# Puts a built Pagewright.app into a DMG whose window shows how to install it. Needs macOS and
# Python 3.11 or later. mac-dmg.sh <Pagewright.app> <output.dmg>, from the repository root.
set -eu
app=$1
dmg=$2
tools=$(mktemp -d)
python3 -m venv "$tools"
"$tools/bin/pip" install --quiet --require-hashes -r scripts/dmg-requirements.txt
mkdir -p "$(dirname "$dmg")"
"$tools/bin/dmgbuild" -s src-tauri/dmg/settings.py -D app="$app" Pagewright "$dmg"
rm -r "$tools"
echo "Made $dmg"
