"""The Mac installer window, for dmgbuild (scripts/mac-dmg.sh runs it).

Tauri makes a .dmg too, but it lays the window out by asking Finder, which GitHub's Macs don't
allow, so its installers open as a plain window (tauri-apps/tauri#1731). dmgbuild writes the
layout straight into the file.
"""

app = defines["app"]  # noqa: F821 (dmgbuild provides it)

files = [app]
symlinks = {"Applications": "/Applications"}
icon = "src-tauri/icons/icon.icns"
background = "src-tauri/dmg/background.png"
format = "UDZO"

# The background shows 660 x 440 below the title bar.
window_rect = ((200, 140), (660, 440 + 32))
icon_size = 104
text_size = 13
icon_locations = {"Pagewright.app": (166, 159), "Applications": (494, 159)}
