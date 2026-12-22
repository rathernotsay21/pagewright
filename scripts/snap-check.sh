#!/bin/sh
# Installs the snap, opens Pagewright under Xvfb and saves a screenshot. Used by the Snap
# workflow on GitHub's Ubuntu machine: snap-check.sh <file.snap>
set -eu
snap=$1

sudo apt-get update -qq
sudo apt-get install -y -qq xvfb xdotool imagemagick >/dev/null
# --dangerous: the file isn't signed by the store yet. It still runs confined.
sudo snap install --dangerous "$snap"

# snapd starts apps through the user's systemd session, which a build machine doesn't open by itself.
sudo loginctl enable-linger "$(id -un)"
XDG_RUNTIME_DIR=/run/user/$(id -u)
DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus
export XDG_RUNTIME_DIR DBUS_SESSION_BUS_ADDRESS
Xvfb :9 -screen 0 1400x900x24 >/dev/null 2>&1 &
sleep 2
export DISPLAY=:9

pagewright >app.log 2>&1 &
sleep 30
mkdir -p screens
import -window root screens/snap.png

fail() {
  echo "$1" >&2
  cat app.log >&2
  exit 1
}
xdotool search --name '^Pagewright$' >/dev/null || fail 'No Pagewright window.'
# The library is made at launch, so it shows that the app can write its data.
ls "$HOME"/snap/pagewright/current/.local/share/io.github.rathernotsay21.pagewright/library.sqlite3 ||
  fail 'No library file in the snap’s data folder.'
# A second launch hands over to the open window and quits, which needs the single-instance name.
timeout 20 pagewright || fail 'A second launch stayed open instead of using the first window.'
echo 'Pagewright installed from the snap and opened'
