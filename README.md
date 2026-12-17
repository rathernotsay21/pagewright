# Pagewright

Typing practice from the books you love. Drop in any DRM-free EPUB, PDF or TXT book and retype it page by page, with live speed and accuracy. Works offline, needs no account, and keeps every book on your computer.

Pagewright is being built in phases (see BUILD_BRIEF.md). This is Phase 1: the app shell, look, menus, storage and automatic builds. Books and typing arrive in the next phases.

## Install a test build

Test builds come from the Release workflow on GitHub (Actions › Release › the latest run › Artifacts).

**Pop!\_OS 24.04 or later:** download `pagewright-linux-deb`, unzip it and double-click the `.deb` file. The COSMIC Store offers to install it. If it doesn't, run `sudo apt install ./Pagewright_*.deb` in a terminal from the download folder.

**Mac (macOS 13 or later):** download `pagewright-macos-dmg`, unzip it, open the DMG and drag Pagewright to Applications. Test builds aren't signed by Apple yet, so the first time: open Pagewright once, then go to System Settings › Privacy & Security and click Open Anyway.

A newer test build installs over an older one; your settings and library are kept.

## Build from source

Requirements: Node 22, Rust (stable), and on Linux Tauri's prerequisites:

```sh
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then:

```sh
npm ci
npm run tauri dev       # run the app
npm run tauri build     # make a .deb (Linux) or .app and .dmg (Mac)
npm run dev             # browser preview; add ?os=linux&theme=ink to the address to switch
```

Checks:

```sh
npm run lint && npm run check && npm test   # interface
npm run test:screens                         # screen tests (Playwright)
cd src-tauri && cargo clippy --all-targets -- -D warnings && cargo test
```

## Your data

Everything lives in one SQLite file, `library.sqlite3`, in the app data folder:

- Mac: `~/Library/Application Support/io.github.rathernotsay21.pagewright/`
- Linux: `~/.local/share/io.github.rathernotsay21.pagewright/`

Pagewright makes no network requests. The open backup format will be documented here when backups arrive.

## Credits

Fonts: Instrument Sans, Literata, Newsreader, iA Writer Quattro, JetBrains Mono and OpenDyslexic, each under the SIL Open Font License (texts in `public/licenses`).

Sample text: the opening of Alice's Adventures in Wonderland by Lewis Carroll (1865), public domain.
