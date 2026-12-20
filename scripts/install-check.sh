#!/bin/sh
# Installs the Linux package in a clean distro container, opens Pagewright under Xvfb and
# saves a screenshot. Used by the Release workflow: install-check.sh <deb|rpm> <package dir> <name>
set -eu
kind=$1
dir=$(cd "$2" && pwd)
name=$3

if [ "$kind" = deb ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq "$dir"/*.deb xvfb xdotool imagemagick dbus-x11 >/dev/null
else
  dnf -y -q install "$dir"/*.rpm xorg-x11-server-Xvfb xdotool ImageMagick dbus-x11 >/dev/null
fi

Xvfb :9 -screen 0 1400x900x24 >/dev/null 2>&1 &
sleep 2
export DISPLAY=:9
eval "$(dbus-launch --sh-syntax)"
pagewright >app.log 2>&1 &
app=$!
sleep 15

mkdir -p screens
import -window root "screens/$name.png"
if ! kill -0 "$app" 2>/dev/null; then
  echo "Pagewright quit on $name:" >&2
  cat app.log >&2
  exit 1
fi
if ! xdotool search --name '^Pagewright$' >/dev/null; then
  echo "No Pagewright window on $name:" >&2
  cat app.log >&2
  exit 1
fi
echo "Pagewright installed and opened on $name"
