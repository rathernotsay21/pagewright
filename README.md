# Pagewright

Typing practice from the books you love. Drop in any DRM-free EPUB, PDF or TXT book and retype it page by page, with live speed and accuracy. Free, for macOS and Linux. Works offline, needs no account, and keeps every book on your computer.

## Adding books

- **Add books** (Ctrl+O, ⌘O on a Mac) opens the system's file dialog; pick one book or many.
- Drop books (or a folder of them) onto the window.
- In the file manager, right-click a book › Open With › Pagewright.
- **Folders** › Add folder…: books in a library folder are added each time Pagewright starts.

Pagewright reads EPUB (2 and 3), PDF with real text, and TXT. It can't read books locked with DRM, or scanned PDFs (run those through text recognition first).

## Free classics

**Free classics** (Ctrl+3, ⌘3 on a Mac) has a starter shelf of 30 classics and five famous papers that come with Pagewright; click **Add** on any of them, no connection needed. Above it, search Project Gutenberg's free books by title or author and language, and click **Add** to download one into your library. Book info links each free book to its source page.

## Reading a book

Click a cover to open the book's page. **Continue** picks up where you left off; click a chapter to start at its first untyped page, or open its page squares to jump anywhere. **Skip** leaves a chapter out of your progress. Every letter you type is saved, so you can stop mid-page, quit, and pick up at the same letter.

Right-click a book (or press the menu key or Shift+F10 on it) to continue or start typing, reset its progress, show its file in the file manager, change its cover, or remove it from the library.

## Stats and tests

**Stats** (Ctrl+5, ⌘5 on a Mac) shows a calendar of practice days with your all-time totals, your daily goal and streak, your most-missed words, achievements, weak keys and slowest letter pairs, speed and accuracy over the last 90 days, and personal bests. Set a daily goal in pages there; meeting it keeps your streak. **Practice weak words** makes a one-minute drill from the words you miss most.

**Typing test** times you for 30 seconds, 1, 2 or 5 minutes on a random passage from your books. On any results card, click a missed word to practice it.

## Install

Download the installer for your computer from the [latest release](https://github.com/rathernotsay21/pagewright/releases/latest). Each release's notes have the same steps.

**Mac (macOS 13 or later):** open `Pagewright_<version>_universal.dmg` and drag Pagewright to Applications. Builds aren't signed by Apple yet, so the first time: open Pagewright once, click Done, then go to System Settings › Privacy & Security and click Open Anyway.

**Debian, Ubuntu and Pop!\_OS:** double-click `Pagewright_<version>_amd64.deb` to install it with your software store, or run `sudo apt install ./Pagewright_*.deb` in a terminal from the download folder.

**Fedora:** double-click `Pagewright-<version>-1.x86_64.rpm` to install it with Software, or run `sudo dnf install ./Pagewright-*.rpm` in a terminal from the download folder.

A newer version installs over an older one; your settings and library are kept. From 0.6.25 on, Pagewright can install new versions itself: turn on **Check for updates** in Settings (Ctrl+, or ⌘,), or answer yes when the Library asks.

How releases are made: see [RELEASING.md](RELEASING.md).

## Build from source

Requirements: Node 22, Rust (stable), and on Linux Tauri's prerequisites:

```sh
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then:

```sh
npm ci
npm run tauri dev       # run the app
npm run tauri build     # make a .deb and .rpm (Linux) or .app and .dmg (Mac)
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

Pagewright goes online only when you use Free classics: to search Project Gutenberg, show the covers of the results, and download a book you pick. If you turn on **Check for updates** (it starts off), it also asks GitHub once a day for the newest release's `latest.json`, and downloads a new version only when you click Install. It sends no analytics and has no account. Classics on the starter shelf come with the app and need no connection.

## Credits

See [CREDITS.md](CREDITS.md) for the free classics' sources. Fonts: Instrument Sans, Literata, Newsreader, iA Writer Quattro, JetBrains Mono and OpenDyslexic, each under the SIL Open Font License (texts in `public/licenses`).

Book fixtures used by the tests are listed with their sources in `tests/fixtures/books/README.md`.

Sample text: the opening of Alice's Adventures in Wonderland by Lewis Carroll (1865), public domain.

## License

Pagewright's code is released under the [MIT License](LICENSE). The bundled books, fonts and papers keep their own licenses, listed above and in CREDITS.md.
