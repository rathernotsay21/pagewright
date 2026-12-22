<p align="center">
  <img src="src-tauri/icons/128x128.png" width="96" height="96" alt="">
</p>

<h1 align="center">Pagewright</h1>

<p align="center">
  <strong>Typing practice from the books you love.</strong><br>
  Retype any DRM-free EPUB, PDF or TXT book page by page, with live speed and accuracy.<br>
  Free for Windows, macOS and Linux. Works offline, needs no account, and keeps every book on your computer.
</p>

<p align="center">
  <a href="https://github.com/rathernotsay21/pagewright/releases/latest"><strong>Download Pagewright</strong></a>
  &nbsp;·&nbsp;
  <a href="https://rathernotsay21.github.io/pagewright/">Website</a>
  &nbsp;·&nbsp;
  <a href="#install">How to install</a>
</p>

![Typing the first page of Alice's Adventures in Wonderland, letter by letter. A mistyped letter turns red and is fixed with Backspace. At the end of a page, a card shows 101 wpm, 99% accuracy, the time and the missed words.](docs/screenshots/typing-demo.gif)

## Type real books

Text you've typed turns dark and the rest waits in grey. A mistake is marked in red where it happened, and your speed and accuracy update as you go. Every letter is saved, so you can stop mid-page, quit, and pick up at the same letter later.

Each book keeps its own theme and font. The fonts include OpenDyslexic, and you can change the text size and caret in the typing settings.

## Bring your own books

![The Library: a Continue card for Alice's Adventures in Wonderland above a grid of book covers.](docs/screenshots/library.webp)

- **Add books** (Ctrl+O, ⌘O on a Mac) opens the system's file dialog. Pick one book or many.
- Drop books, or a folder of them, onto the window.
- In the file manager, right-click a book › Open With › Pagewright.
- **Folders** › Add folder…: books in a library folder are added each time Pagewright starts.
- Copy any text, such as an article or a poem, and paste it on the Library (Ctrl+V, ⌘V on a Mac). Give it a title and it's a book like the others. **Paste text** opens the same window empty, to paste or type into.

Pagewright reads EPUB (2 and 3), PDF with real text, and TXT. It can't read books locked with DRM, or scanned PDFs (run those through text recognition first).

Click a cover to open the book's page. **Continue** picks up where you left off. Click a chapter to start at its first untyped page, or open its page squares to jump anywhere. **Skip** leaves a chapter out of your progress. Right-click a book (or press the menu key or Shift+F10 on it) to reset its progress, show its file, change its cover, or remove it.

## Start with free classics

![Free classics: a search box for Project Gutenberg and the starter shelf of classic book covers, each with an Add button.](docs/screenshots/classics.webp)

**Free classics** (Ctrl+3, ⌘3 on a Mac) has a starter shelf of 26 classics and four famous papers that come with Pagewright. Click **Add** on any of them, no connection needed. Above it, search Project Gutenberg's free books by title or author and language, and click **Add** to download one into your library. Book info links each free book to its source page.

## Watch yourself improve

![Stats: a practice calendar with all-time totals, then cards for the daily goal, a 13-day streak and the most-missed words.](docs/screenshots/stats.webp)

**Stats** (Ctrl+5, ⌘5 on a Mac) shows a calendar of practice days with your all-time totals, your daily goal and streak, your most-missed words, achievements, weak keys and slowest letter pairs, speed and accuracy over the last 90 days, and personal bests. Meeting your daily goal keeps your streak. **Practice weak words** makes a one-minute drill from the words you miss most.

**Typing test** times you for 30 seconds, 1, 2 or 5 minutes on a random passage from your books. On any results card, click a missed word to practice it.

## Install

Get the installer for your computer from the [latest release](https://github.com/rathernotsay21/pagewright/releases/latest), under **Assets**.

### Mac

macOS 13 or later, Apple silicon or Intel.

1. Download `Pagewright_<version>_universal.dmg`.
2. Open it and drag Pagewright to Applications.
3. Open Pagewright. Builds aren't signed by Apple yet, so macOS says it can't verify the app. Click **Done** (or **OK**).
4. Open **System Settings › Privacy & Security**, scroll down and click **Open Anyway** next to Pagewright. When macOS asks again, click **Open Anyway** and enter your password.

You only do steps 3 and 4 once.

#### If the icon shows in the Dock but no window opens

macOS can lose your approval after **Open Anyway**. We've seen it happen after clicking **Use Password**. Pagewright then waits behind a check that never finishes, and reinstalling it the same way doesn't help.

The steps below make macOS skip its check for the file you downloaded. Only do this with a `.dmg` from the [releases page](https://github.com/rathernotsay21/pagewright/releases).

1. Quit Pagewright and eject the Pagewright disk in Finder.
2. Open **Terminal** and run this on the download, not on the app in Applications:

   ```sh
   xattr -d com.apple.quarantine ~/Downloads/Pagewright_*.dmg
   ```

3. Open the `.dmg` again, drag Pagewright to Applications and choose **Replace**.
4. Restart your Mac, then open Pagewright.

### Windows

Windows 10 or 11, 64-bit.

1. Download `Pagewright_<version>_x64-setup.exe`. If your browser says the file isn't commonly downloaded, choose to keep it.
2. Open it. Builds aren't signed yet, so Windows says **Windows protected your PC**. Click **More info**, then **Run anyway**.
3. Follow the steps. Pagewright installs for your account only, so Windows doesn't ask for an administrator.

If Windows blocks the file and there is no **Run anyway**, Smart App Control is on. It refuses apps that aren't signed and can't make an exception for one app, so Pagewright only runs there with it turned off (Windows Security › App & browser control). That lowers your computer's protection for every app, so think twice before turning it off for this one.

To uninstall Pagewright, open Windows Settings › Apps and find it in the list. Your library stays on the computer unless you tick **Delete the application data**.

### Debian, Ubuntu and Pop!\_OS

64-bit Intel or AMD. Debian 12, Ubuntu 22.04, Pop!\_OS 22.04 or later.

1. Download `Pagewright_<version>_amd64.deb`.
2. Double-click it to install it with your software store.

Or, in a terminal in your download folder:

```sh
sudo apt install ./Pagewright_*.deb
```

### Fedora

64-bit Intel or AMD. Fedora 41 or later.

1. Download `Pagewright-<version>-1.x86_64.rpm`.
2. Double-click it to install it with Software.

Or, in a terminal in your download folder:

```sh
sudo dnf install ./Pagewright-*.rpm
```

### Updates

A newer version installs over an older one, and your settings and library are kept. From 0.6.25 on, Pagewright can install new versions itself: click **Turn on** when the Library asks "Get new versions?", or turn on **Check for updates** in Settings (Ctrl+, or ⌘,). It checks once a day and asks before installing anything.

## Your data

Everything lives in one SQLite file, `library.sqlite3`, in the app data folder:

- Mac: `~/Library/Application Support/io.github.rathernotsay21.pagewright/`
- Windows: `%APPDATA%\io.github.rathernotsay21.pagewright\`
- Windows, from the Microsoft Store: `%LOCALAPPDATA%\Packages\Pagewright.PagewrightTyping_erm2w7xfkr54t\LocalState\`
- Linux: `~/.local/share/io.github.rathernotsay21.pagewright/`
- Linux, from the Ubuntu store: `~/snap/pagewright/current/.local/share/io.github.rathernotsay21.pagewright/`

The Ubuntu store's and the Microsoft Store's copies each keep a library of their own. To bring your books and progress over from the `.deb` or the setup program's copy, back up there and restore the backup in the store's copy. Windows deletes the Microsoft Store copy's library when you uninstall it, so back up first if you want to keep it.

Settings › Your data can back up your library to a file, restore one, and show the data folder. A backup is a plain SQLite file too, which other programs can open: [docs/data-format.md](docs/data-format.md) says what's in it.

Pagewright goes online only when you use Free classics: to search Project Gutenberg, show the covers of the results, and download a book you pick. If you turn on **Check for updates** (it starts off), it also asks GitHub once a day for the newest release's `latest.json`, and downloads a new version only when you click Install. It sends no analytics and has no account. Classics on the starter shelf come with the app and need no connection.

On Windows, Pagewright's window is drawn by Microsoft's WebView2, which comes with Windows 11. If it's missing, the setup program downloads it from Microsoft. WebView2 can send diagnostic data about itself to Microsoft, under [Microsoft's privacy statement](https://privacy.microsoft.com/privacystatement); Windows Settings › Privacy & security › Diagnostics & feedback limits how much.

The [privacy policy](PRIVACY.md) says all of this in one place.

## Keyboard and screen readers

Everything works from the keyboard, and Ctrl+/ (⌘/ on a Mac) lists the shortcuts. While you type a page, Esc pauses it, and Tab then reaches the buttons.

On Linux, the app has been tried with the Orca screen reader. Press Insert+Z once before typing a page or a search: until then Orca takes single letters as its own commands. VoiceOver on the Mac and Narrator on Windows haven't been tried yet.

## Known issues

- Linux computers with an NVIDIA graphics card haven't been tested. Pagewright draws without the graphics card on Linux, whichever one you have, so it doesn't depend on its driver.
- The Ubuntu store's copy can read books in your home folder, but not in hidden folders. For a USB stick or another drive, run `sudo snap connect pagewright:removable-media` once.
- Books you added before version 0.6.29 keep the text and chapters they were added with. To get the better chapters for a Project Gutenberg book, remove it, quit and reopen Pagewright, and add it again. If its chapters changed, its progress starts over; your stats keep every page.
- On Windows, input methods for languages such as Vietnamese or Japanese haven't been tried yet.

[Open an issue](https://github.com/rathernotsay21/pagewright/issues) if something else goes wrong.

## Build from source

Requirements: Node 22 and Rust (stable). Windows also needs the C++ build tools from Visual Studio, and Linux needs Tauri's prerequisites:

```sh
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then:

```sh
npm ci
npm run tauri dev       # run the app
npm run tauri build     # make a .deb and .rpm (Linux), .app and .dmg (Mac) or setup .exe (Windows)
npm run dev             # browser preview; add ?os=linux&theme=ink to the address to switch
```

Checks:

```sh
npm run lint && npm run check && npm test   # interface
npm run test:screens                         # screen tests (Playwright)
cd src-tauri && cargo clippy --all-targets -- -D warnings && cargo test
```

How releases are made: see [RELEASING.md](RELEASING.md).

## Code signing policy

The Windows setup program isn't signed yet. Pagewright is applying to SignPath Foundation, which signs open-source software for free. If it's accepted:

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers and reviewers: [rathernotsay21](https://github.com/rathernotsay21)
- Approvers: [rathernotsay21](https://github.com/rathernotsay21)

Only setup programs that this repository's [Release workflow](.github/workflows/release.yml) builds from a tagged version will be signed, and an approver approves each one by hand.

**Privacy:** this program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. [Your data](#your-data) says when Pagewright goes online and what WebView2 does on Windows.

## Credits

See [CREDITS.md](CREDITS.md) for the free classics' sources. Fonts: Instrument Sans, Literata, Newsreader, iA Writer Quattro, JetBrains Mono and OpenDyslexic, each under the SIL Open Font License (texts in `public/licenses`).

Book fixtures used by the tests are listed with their sources in `tests/fixtures/books/README.md`.

Sample text: the opening of Alice's Adventures in Wonderland by Lewis Carroll (1865), public domain.

## License

Pagewright's code is released under the [MIT License](LICENSE). The bundled books, fonts and papers keep their own licenses, listed above and in CREDITS.md.
