#!/bin/sh
# Test only: installs an older Pagewright and updates it to the latest release from its Settings.
# update-check.sh <deb|rpm> <old package> <new version> <name>. Runs as root in a container.
set -eu
kind=$1 old=$2 new=$3 name=$4
if [ "$kind" = deb ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq "$old" ca-certificates xvfb xdotool imagemagick dbus-x11 >/dev/null
  version() { dpkg-query -W -f '${Version}' pagewright; }
else
  dnf -y -q install "$old" xorg-x11-server-Xvfb xdotool ImageMagick dbus-x11 procps-ng >/dev/null
  version() { rpm -q --qf '%{VERSION}' pagewright; }
fi
# Containers have no password prompt, so pkexec runs its command straight away and notes it.
mkdir -p screens
cat >/usr/local/bin/pkexec <<SH
#!/bin/sh
echo "pkexec \$*" >>$PWD/screens/$name-pkexec.txt
exec "\$@"
SH
chmod 755 /usr/local/bin/pkexec
export PATH="/usr/local/bin:$PATH"

Xvfb :9 -screen 0 1400x900x24 >/dev/null 2>&1 &
sleep 2
export DISPLAY=:9
eval "$(dbus-launch --sh-syntax)"
echo "Before: $(version)"
pagewright >"screens/$name.log" 2>&1 &
sleep 12
before=$(pgrep -x pagewright)
shot() { import -window root "screens/$name-$1.png"; }
xdotool mousemove 600 400 click 1
xdotool key ctrl+comma
sleep 2; shot 1-settings
xdotool mousemove 615 753 click 1
sleep 8; shot 2-checked
xdotool click 1
sleep 2; shot 3-confirm
xdotool key Tab
sleep 0.5
xdotool key Return
for _ in $(seq 60); do
  sleep 2
  now=$(pgrep -x pagewright || true)
  if [ "$(version)" = "$new" ] && [ -n "$now" ] && [ "$now" != "$before" ]; then break; fi
done
sleep 8; shot 4-after
echo "After: $(version); process $before -> $(pgrep -x pagewright || echo none)"
cat "screens/$name-pkexec.txt" || true
cat "screens/$name.log" || true
test "$(version)" = "$new"
test "$(pgrep -x pagewright)" != "$before"
xdotool search --name '^Pagewright$' >/dev/null
echo "Updated to $new and restarted on $name"
