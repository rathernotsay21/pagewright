# Build brief: Pagewright for macOS and Linux

## Your role and the goal

You are a senior product engineer and interface designer building a desktop app for macOS and Linux, starting from an empty repository. This brief is the source of truth. Where it is silent, choose what a careful Mac developer with excellent taste would choose, and record the choice in one line in ARCHITECTURE.md.

The product: Pagewright, a desktop app for macOS and Linux that turns any DRM-free ebook into typing practice. People drop in an EPUB, PDF or TXT file and retype the book page by page, as on TypeLit.io, with live speed and accuracy, saved progress and history. On a Mac it ships as a signed DMG that installs by dragging the app to Applications; on Linux it ships as a .deb package that installs on Pop!\_OS with a double-click. It works offline, needs no account, and keeps every book and statistic on the user’s computer.

The code lives in the owner’s private GitHub repository, github.com/rathernotsay21/pagewright. Commit in small, well-described steps and keep the main branch always buildable.

The bar: it should feel like a small, well-made app from an independent studio, at home on a Mac and on Pop!\_OS: calm, fast and typographically careful. The code should be something another senior engineer is glad to inherit: small, typed, tested and plain.

Principles, in priority order:

1. The typing moment comes first. Nothing may add latency, layout shift or visual noise to the page being typed.
2. Honest numbers. Speed, accuracy and progress use standard definitions and are never inflated.
3. Local and private. No accounts, no analytics, and no network calls except the ones the user starts (free-book search and download, an opt-in update check).
4. Native manners. Menus, shortcuts, windows, dialogs and file handling behave the way Mac users and Pop!\_OS users each expect.
5. Less, but better. One excellent version of a feature beats three average options.

## Fixed decisions: platform and stack

These are decided. Ask before changing any of them.

| Area | Decision | Why |
| --- | --- | --- |
| App shell | Tauri 2 (latest 2.x) with a Rust backend | Small downloads, uses each system’s own WebKit, and builds the Mac DMG and the Linux .deb from one codebase |
| Interface | Svelte 5 (runes), TypeScript in strict mode, Vite | Fine-grained updates for a page of 2,000 characters, little boilerplate |
| Styling | Hand-written CSS: one tokens file of custom properties plus component-scoped styles | Full control of the look; no generic kit |
| Storage | SQLite in the app data folder, accessed only from Rust commands (rusqlite) | One file, fast, simple backups, a clean typed boundary |
| Import parsing | TypeScript in a Web Worker: fflate for zip, a DOM-free HTML/XML parser (htmlparser2 or parse5), pdf.js (pdfjs-dist) for PDF | The window stays smooth during big imports; the code is testable in Node |
| Tests | Vitest for logic, Playwright against the dev server for screens, cargo test for Rust | Fast checks for pure logic, real pictures of real screens |
| Lint and format | ESLint and Prettier (or Biome), rustfmt, clippy with warnings as errors | One consistent style; warnings fail the build |
| Release | GitHub Actions with tauri-apps/tauri-action: a macOS runner for the universal DMG (Apple Silicon and Intel), an Ubuntu runner for the .deb | The owner develops on Linux and has no Mac |

The development machine runs Pop!\_OS (Ubuntu-based Linux). Install Tauri’s Linux prerequisites from the official docs, run the app there with `npm run tauri dev`, and let CI produce the macOS builds. Everything except final Mac polish must be checkable on Linux. Pop!\_OS is a release target too, not only the development machine.

Version traps. Check the current official docs before writing code against any API:

- Tauri 2, not Tauri 1. Use capability and permission files, the plugin packages (`@tauri-apps/plugin-dialog`, `-fs`, `-opener`, `-updater`, `-window-state`) and `invoke` from `@tauri-apps/api/core`. There is no `allowlist` in Tauri 2.
- Svelte 5, not Svelte 4. Use `$state`, `$derived`, `$effect`, `$props` and `onclick`. No `export let`, no `$:` statements, no `on:click`, no stores for local state.
- pdf.js needs its worker set up for a bundled, offline app. Confirm it loads from local files with no network.
- Files opened from Finder arrive through a macOS app event, both at launch and while running. Confirm the current Tauri way to receive them.

## Features

### Library

- A shelf of covers in a responsive grid at real book proportions (2:3), most recently opened first. Each cover shows title, author and a thin progress line. A Continue strip above the shelf shows the current book, chapter, page and percent.
- Main sections in the toolbar, mirroring TypeLit’s tabs: Library, Recent, Free classics, Typing test.
- Adding books: drop files or folders anywhere on the window; File > Import… (⌘O); Open With from Finder or the Pop!\_OS file manager (file associations for .epub, .pdf and .txt); File > New Book from Clipboard for pasted text.
- Formats: EPUB 2 and 3, PDF with a text layer, TXT in any common encoding. DRM-locked books and scanned PDFs get a short, kind explanation, never an error code.
- Library folders (from retype): the user can add folders, and new books in them appear on launch.
- Duplicates are detected by a hash of the file; importing the same file again opens the existing book.
- Books without a cover get a generated typographic cover: title and author set in the reading font on a color picked from a curated palette by hashing the title. Never a gray placeholder box.
- Search by title or author (⌘F). Removing a book offers Undo.

### Book page

- Header, as in TypeLit’s book view: cover, title, author, average WPM and accuracy, chapters completed (3 / 12), pages completed (31 / 115), a progress bar with percent, and the book’s description collapsed to three lines.
- One row per chapter with its page count and progress. Clicking a row starts at its first unfinished page. A row expands into a grid of numbered page squares (done, current, not started) for jumping to any page.
- Any chapter can be skipped (front matter, notes, index).
- Actions: Continue, Reset progress (with confirmation), Book info (source file, import date and, for free classics, source and license).

### Typing screen

- A slim top bar like TypeLit’s: Back on the left; chapter, page X of Y, live WPM and accuracy in the center; restart and settings on the right. The bar fades to 30% opacity while typing and returns when the pointer moves.
- The page: a chapter’s first page starts with its heading, which is typed like any other text. Paragraphs have clear space between them, in a centered column of 60 to 70 characters per line.
- Untyped text is muted but easy to read, typed text is full ink, and a mistake shows the letter actually typed in the error color (TypeLit’s “show literal mistypes”). A setting shows the expected letter instead.
- Caret styles: line (default), block, underline, none. Smooth gliding caret on by default.
- Auto-scroll keeps the current line in the upper third of the window.
- Page arrows at the bottom; ⌘\[ and ⌘\] go to the previous and next page; ⌘R restarts the page; Esc pauses and shows a small pause card.
- Focus mode in full screen (⌃⌘F) hides everything but the page.
- Live stats can be hidden, or updated per word, line or page (TypeLit’s options).

### Page results

- After the last character, a compact card slides up under the page: WPM, accuracy, time, mistakes, the words missed (click one to practice it) and a comparison with the user’s average for this book. Return goes to the next page; a setting starts the next page automatically.
- Finishing a chapter or a book gets one quiet, well-made moment. For a book: the cover, “The End” set in the reading font, and total pages and time. No confetti.

### Stats and motivation

- Totals: words typed, pages, books finished, time practiced, current and best streak.
- Charts: WPM and accuracy per day with a 7-day average line, a year calendar of practice days, personal bests per book and overall.
- Weak spots (from Amphetype): a keyboard heat map of miss rate per key, slowest letter pairs and most-missed words. Practice Weak Words builds a one-minute drill from words in the user’s own books.
- Levels from total correct characters, plus about ten achievements with original badge art (first page, first chapter, first book, 7-day streak, 60 WPM, a full page at 98% accuracy). Each is announced once with a small toast, never during a page.
- A daily goal (default: one page) drives the streak, counted in the user’s local time.

### Typing test

- Timed tests of 30 seconds or 1, 2 or 5 minutes on random passages from the user’s books or the starter shelf. Same engine and results card, plus a history chart.

### Free classics

- Starter shelf: 8 to 12 short classics bundled in the app from Standard Ebooks, which dedicates its ebook files to the public domain (CC0) and only publishes texts thought to be public domain in the US. Credit Standard Ebooks in About.
- In-app search of Project Gutenberg, starting from its OPDS feed (https://www.gutenberg.org/ebooks/search.opds/), with title, author and language filters and covers. One click downloads the EPUB into the library.
- Follow Gutenberg’s rules for OPDS apps: a User-Agent that names the app and includes a contact address, and no more requests than a person browsing would make (one page of results at a time; the next page only on scroll). Cache responses. No bulk downloads.
- Gutenberg expects to retire its XML OPDS feeds in 2027, so keep the catalog client behind a small interface that can move to its JSON feed or its weekly catalog file (pg\_catalog.csv).
- Strip Gutenberg’s license header and footer from the typing text; keep a source note and a link to the book’s Gutenberg page in Book info.

### Settings (⌘,)

- Typing: error mode, paragraph key, caret style and smooth caret, punctuation and accent leniency, ignore capitalization, skip punctuation, stats update rate, idle pause delay, page length.
- Appearance: theme (Paper, Sepia, Ink, or follow the system), reading font and size, line spacing, text width.
- Library: library folders; show or hide the starter shelf.
- Data: export a backup (a zip of plain JSON plus each book’s text), restore a backup, reset statistics, show the data folder in Finder or the Linux file manager.
- Sound: an optional soft key sound, off by default.

### Mac behavior

- Native menu bar: the app menu (About, Settings ⌘,, Hide, Quit), File (Import… ⌘O, New Book from Clipboard), standard Edit, View (Library ⌘1, Recent ⌘2, Free classics ⌘3, Typing test ⌘4, text size ⌘+ ⌘− ⌘0, Enter Full Screen ⌃⌘F), Window and Help.
- Window: unified title bar with the traffic lights inset in the toolbar (overlay title bar, hidden title), a draggable toolbar, minimum size about 900 × 600, size and position remembered.
- Native open dialogs. Open With from Finder and dropping a file on the Dock icon both import.
- Follows light and dark appearance; respects Reduce Motion and Increase Contrast.
- Requires macOS 13 or later; universal binary.

### Linux behavior (Pop!\_OS)

- Targets Pop!\_OS 24.04 and 26.04 on 64-bit Intel and AMD machines; other Ubuntu-based systems of the same age should work too.
- Every ⌘ shortcut uses Ctrl instead (Settings is Ctrl+comma).
- No menu bar inside the window: the same commands live in a menu button in the toolbar, as in current Linux apps, and every shortcut still works.
- The desktop’s own title bar and window buttons; never imitate macOS traffic lights.
- Pagewright appears in the app launcher with its icon, and Open With Pagewright works for .epub, .pdf and .txt files in the file manager.
- Follows the desktop’s light and dark setting where the system reports it.
- The same bundled fonts and the same backup format as on the Mac, so pages look the same and a backup moves between the two.

## Turning books into typing pages

Every importer runs in a Web Worker, implements one shared interface, and returns the same normalized Book: metadata, cover, chapters, and each chapter’s text as paragraphs. Pages are computed from that. Import failures return a typed reason the interface can explain in plain words.

### EPUB

- Read META-INF/container.xml, then the package file: metadata (title, creator, language, description), manifest, and the spine in reading order (respect linear="no").
- Chapter titles come from the EPUB 3 nav document or the EPUB 2 NCX. When one file holds several chapters (common in Project Gutenberg EPUBs), split it at the table of contents’ fragment anchors.
- Cover: the manifest item with properties="cover-image", else the one named by the cover meta tag.
- Text: walk the XHTML. Block elements (p, div with text, h1–h6, li, blockquote, pre, dt, dd) become paragraphs; br becomes a line break inside a paragraph (poetry). Drop scripts, styles, images, note references, footnotes, endnotes, page-break markers (epub:type) and hidden elements.
- Mark likely front and back matter (cover, title page, copyright, contents, colophon, license, index) as skipped by default; the user can include them.
- If META-INF/encryption.xml shows encrypted content, the book has DRM: stop and explain.

### PDF

- Extract text with pdf.js. Rebuild lines from item positions, then paragraphs from line gaps and indentation. Rejoin words hyphenated across lines when the joined word appears elsewhere in the book.
- Remove running headers, footers and page numbers: short lines repeating at the same position across pages.
- If most pages have no text, it’s a scan: explain that scanned PDFs need text recognition first and aren’t supported.
- Chapters from the PDF outline when present; else from heading-like lines; else one chapter per 20 pages.

### TXT

- Detect the encoding: byte-order mark, else valid UTF-8, else Windows-1252. Normalize line endings.
- Strip Project Gutenberg’s header and footer (the “\*\*\* START OF” and “\*\*\* END OF” markers).
- Unwrap hard-wrapped text: blank lines separate paragraphs, and single line breaks inside a paragraph become spaces, except in poetry-like runs of short, similarly indented lines.
- Chapters from heading lines (CHAPTER, Chapter, BOOK, PART, with arabic or roman numerals); else one chapter.

### Clean-up for every format

- Unicode NFC. Remove soft hyphens, zero-width characters and control characters. Turn every kind of space (no-break, thin, hair, narrow) into a normal space and collapse runs.
- Expand ligatures (ﬁ ﬂ ﬀ ﬃ ﬄ) into letters and the ellipsis character into three periods.
- Keep curly quotes, apostrophes and dashes on screen; the engine accepts the plain keyboard key for them.
- Characters a standard keyboard can’t type (†, §, ½, × and similar) stay visible and the caret skips them automatically.

### Pages

- Target about 1,400 characters per page, roughly one TypeLit page. Settings offer short (about 800) and long (about 2,500).
- A page never crosses a chapter boundary and never splits a word. End at a paragraph break within 30% of the target, else at the end of a sentence.
- Pages depend only on the text and the page-length setting, never on window size.
- Store progress as completed character ranges within each chapter, not page numbers, so changing the page length keeps the user’s place and history.

## The typing engine

The engine is pure TypeScript with no interface or Tauri imports, and it is fully unit-tested. The typing screen only renders its state.

### Input

- Capture typing with a hidden, always-focused textarea (autocomplete, autocorrect, autocapitalize and spellcheck off), not global keydown handlers. Read beforeinput, input and composition events so dead keys and input methods work: accented letters, Vietnamese Telex and VNI, Chinese pinyin and so on. Feed only committed text to the engine, never text still being composed. Test input methods on both systems: the Mac’s built-in ones, and IBus or Fcitx on Pop!\_OS.
- Delete removes one character; Option-Delete on a Mac and Ctrl+Backspace on Linux remove back to the start of the word. Ignore key auto-repeat so a held key doesn’t create a burst of errors.
- macOS text substitutions (smart quotes, smart dashes, period after a double space, autocorrect) must never change what reaches the engine. Test on a Mac with all of them turned on.

### Matching

- Exact match after NFC, plus these equivalences: ‘ matches ‘ ’ ‚ ‛ ′ ʼ; “ matches “ ” „ ‟ ″ « »; - matches – — ― ‒ −.
- Settings: accept unaccented letters for accented ones (compare after removing combining marks), ignore capitalization, skip punctuation (TypeLit’s options).
- Paragraph and line breaks take Return by default, or Space if the user prefers. Show a subtle ↵ at the end of a paragraph only when the caret reaches it.

### Error modes (setting)

- Free (default, as on TypeLit): a wrong key marks the character as a mistake and moves on; Delete lets the user fix it.
- Fix words: mistakes can be fixed until the next space; Space is refused while the current word has an error, with a brief shake of that word.
- Stop on error (TypeLit’s “stop cursor after mistype”): the caret stays until the right key is pressed.

Each character is pending, correct, wrong, or corrected (wrong first, then fixed). Keystroke counts and timings are kept apart from this text state.

### Timing and numbers

- The clock starts at the first keystroke. After 5 seconds without input it pauses, and the idle time doesn’t count (TypeLit shows “Timer paused”); the next key resumes it.
- WPM = (correct characters ÷ 5) ÷ active minutes. Also keep raw WPM from all typed characters.
- Accuracy = correct keystrokes ÷ all keystrokes that typed a character, so fixed mistakes still count against it.
- Per key and per letter pair: attempts, misses, and the time since the previous keystroke (ignore gaps over 2 seconds). Per word: misses. Store these as totals, not raw keystroke logs.

### Rendering

- Render each page once: words in spans that never break across lines, characters in spans inside them. On each keystroke, change only the affected spans’ classes; never re-render the page. Keystroke to paint must stay under one frame: 8 ms on a 120 Hz display.
- One caret element, positioned from the target character’s offsets with a CSS transform. It glides for 80 to 100 ms when smooth caret is on, blinks only after 500 ms of idle, and doesn’t move with animation when Reduce Motion is on.
- Recompute caret positions when the window size, font, text size or line spacing changes.

## Design direction

Follow TypeLit’s structure and flow closely: the shelf of books with page counts, the book page with chapter rows, the typing page under a slim top bar, untyped text muted and typed text bright, the actual wrong letter in red, and a settings panel with caret styles. Make the look entirely your own: don’t copy TypeLit’s name, logo, wording, artwork, colors or code. The feeling to aim for is a quiet reading room.

### Typography

- Interface font and default reading font: Instrument Sans. Reading font choices: Instrument Sans, Literata, Newsreader, iA Writer Quattro and JetBrains Mono. Bundle all of them (each is under the SIL Open Font License) and ship their licenses.
- Reading text 22 px by default (adjustable from 16 to 32), line height 1.7, 60 to 70 characters per line. Interface text on a clear scale (for example 12, 13, 15, 17, 22, 28 px), with tabular figures for every number.
- No italic text anywhere in the interface. Emphasis comes from weight, size, color or spacing. Book text is shown upright too.
- Proper typography in interface copy: curly quotes and apostrophes, real ellipses, en dashes in ranges, no-break spaces between numbers and units.

### Color and themes

- Three themes plus Follow System: Paper (warm off-white), Sepia, and Ink (warm near-black, never pure black). Every color is a token; no raw hex values in components.
- Untyped text must stay comfortable to read, because the user reads it while typing: at least 4.5:1 contrast against the page. Typed text is full ink. Mistakes use a warm red plus an underline, so color is never the only signal. Offer a color-blind-safe mistake color.
- One restrained accent color for the caret, focus rings and selected controls.

### Layout and components

- Generous whitespace on an 8-point grid. The page is the hero; chrome stays minimal.
- A toolbar with a segmented control for the main sections. Add a sidebar only where a screen truly needs one.
- Covers at real book proportions with a soft shadow, a 3 to 4 px corner radius and no borders.
- Icons from one open-license outline set (Lucide or Phosphor) at a consistent stroke, or drawn for this app. Never emoji.
- Empty states: one plain sentence and one action, with an optional small illustration in the app’s style.

### Motion

- Short and purposeful: 120 to 200 ms ease-out for panels and cards, the caret glide, and a quick cross-fade between pages. No bounce, no parallax, no animated backgrounds.

### Voice

- Plain, warm and short: “Drop a book here to add it.” rather than “Upload your content to get started!” Error messages say what happened and what to do next.

### App icon and DMG window

- App icon: an original mark (for example an open book with a text caret) on a 1024 px master that follows Apple’s current macOS icon grid and template, and stays legible at 16 px. Linux gets the same mark as square PNG icons for the app launcher.
- DMG window: a custom background with the app on the left, Applications on the right, and a quiet arrow between them.

## Engineering standards

### Structure

- Organize by feature, with pure logic kept apart from screens:
  - `src/lib/engine`: the typing engine (pure)
  - `src/lib/import`: EPUB, PDF and TXT importers, clean-up and pagination (pure, runs in a worker)
  - `src/lib/stats`: metrics and totals (pure)
  - `src/lib/platform`: the only code that talks to Tauri, behind a typed interface with two implementations: Tauri, and in-memory for browser previews and tests
  - `src/lib/ui`: design tokens and a few primitives (Button, SegmentedControl, ProgressBar, Cover, Toggle, Popover)
  - `src/screens`: Library, Book, Typing, Results, Stats, Test, Classics, Settings
  - `src-tauri`: window and menus, file-open events, SQLite storage commands, catalog downloads
- Components stay small and single-purpose (about 200 lines at most). Derived values use `$derived`, never effects.
- Types make invalid states impossible: discriminated unions for screen state, import results and engine state, instead of optional fields and runtime checks.
- Errors are values at the boundaries. Importers return a typed result with a user-facing reason; Rust commands return `Result` with error types that map to clear messages. No empty catch blocks and no swallowed errors.
- Add a dependency only when it removes real complexity, and justify each one in a line in ARCHITECTURE.md. No component libraries, no CSS frameworks, no lodash or moment.
- Comments explain why, not what. No commented-out code, no leftover TODOs, no debug logging.
- Names are plain and specific. No Manager, Helper or Service suffixes on simple things, and no catch-all utils file.

### Testing

- Engine: every error mode, the equivalences, composition input, Delete and Option-Delete, idle pause, and WPM and accuracy math, as table-driven tests.
- Importers: a fixtures folder of small, real public-domain files, including hard cases: a Gutenberg EPUB with several chapters per file, an EPUB 2 with only an NCX, a DRM-flagged EPUB, a two-column PDF, a scanned PDF, and a hard-wrapped TXT in Windows-1252. Snapshot the normalized output.
- Pagination: no page crosses a chapter or splits a word; progress survives a page-length change.
- Screens: Playwright screenshots of Library, Book, Typing (mid-page with a mistake), Results and Stats in all three themes, using the in-memory platform.

### Performance budgets (measure, don’t guess)

- Keystroke to paint under 8 ms on an Apple Silicon Mac, with no dropped frames while typing.
- Launch to a usable library in under 1 second.
- A 3 MB EPUB imports in under 2 seconds with visible progress and a responsive window.
- Memory under 250 MB with 200 books in the library.
- DMG and .deb each under 25 MB.

### Accessibility

- Every control works from the keyboard and shows a visible focus ring. Accessible labels on all controls and numbers, checked with VoiceOver on Mac and Orca on Linux. WCAG AA contrast in every theme. Respect Reduce Motion and Increase Contrast.

### Privacy and data

- No telemetry. The network is used only for free-classics search and download and for an opt-in update check. Books and statistics stay in the app’s data folder, and the backup format is open and documented in the README.

## Avoiding AI slop

Generated apps tend to look and read alike. None of the following may ship.

### In the interface

- Purple-to-blue or neon gradients, gradient text, frosted glass on everything, glowing shadows.
- Emoji as icons or decoration; sparkles; rockets.
- The default component-kit look: identical rounded cards with drop shadows everywhere, one sans-serif at every size, gray-on-gray low contrast.
- Marketing copy inside the app (“Supercharge your typing journey!”), greetings with emoji, exclamation marks in interface text.
- Dashboards of big numbers with made-up trend arrows; charts whose legends, gridlines and colors add nothing.
- Spinners or skeleton screens for things that are instant; toasts for routine actions; confirmation dialogs for actions that Undo can reverse.
- Placeholder content (lorem ipsum, “John Doe”, stock photos) in any build.
- Bouncy or slow animation, animated backgrounds, confetti.

### In the code

- One giant component or file; copy-pasted logic; props passed down through many layers.
- `any`, non-null assertions that silence the compiler, `@ts-ignore`.
- Abstractions with a single caller; factories and managers for simple functions; configuration-driven everything.
- Defensive checks for states the types already rule out.
- HTML parsed with regular expressions; SQL built from strings instead of parameters.
- Comments that restate the code, banner comments, commented-out code.
- Simulated or stubbed features reported as finished; tests that can’t fail; mocks of the code under test.
- APIs written from memory. Check the current docs for Tauri 2, Svelte 5, pdf.js and Apple’s signing tools before using them.

The remedy is the same everywhere: fewer, better pieces. When in doubt, cut.

## Shipping for Mac and Linux

Set up the release pipeline in Phase 1, so a downloadable DMG and .deb exist from the first week.

- Builds: a GitHub Actions workflow on version tags (v\*) and manual runs. A macOS runner builds the universal DMG (universal-apple-darwin) with tauri-apps/tauri-action; an Ubuntu runner builds the .deb. Pushes to main run only the tests and lint, on Linux.
- Build costs: the repository is private, so Actions time comes from a $12 monthly allowance, and macOS minutes cost about ten times as much as Linux minutes. Build macOS only for version tags and manual runs, cache Rust builds, and cancel superseded runs.
- Public downloads: files attached to releases in a private repository can’t be downloaded by the public, and the updater needs public files too. Publish releases to the public repository the owner chooses, using tauri-action’s owner and repo inputs (they need GITHUB\_TOKEN set to a token that can write there, plus a releaseCommitish).
- Linux package: the .deb is the main Linux download. Build it on the oldest Ubuntu runner GitHub still offers so it installs on Pop!\_OS 24.04 and 26.04, and declare WebKitGTK and every other dependency so the system installs them too. On Pop!\_OS 24.04 and later, double-clicking a .deb opens the COSMIC Store, which offers to install it: test exactly that on a clean install of each version. Document `sudo apt install ./<file>.deb` as the fallback. Add an AppImage only if it runs on a clean Pop!\_OS with no extra setup.
- Linux graphics: WebKitGTK can show a blank or flickering window on some NVIDIA setups, and Pop!\_OS ships an NVIDIA edition. Test on NVIDIA hardware, and apply Tauri’s documented workarounds (such as WEBKIT\_DISABLE\_DMABUF\_RENDERER=1, set in main() before the webview starts) only where the problem is confirmed, since they slow rendering for everyone else.
- DMG styling: Tauri offers DMG options (background, windowSize, appPosition, applicationFolderPosition), but its docs warn that icon sizes and positions aren’t applied when the DMG is built in CI (tauri-apps/tauri#1731). Build the .app with Tauri, then make the styled DMG with a tool that writes the Finder layout without driving Finder (such as dmgbuild). Mount the CI-built DMG on a Mac and confirm the background and icon positions show.
- Signing: a Developer ID Application certificate, which only the Apple Developer account holder can create. Store it as GitHub secrets: APPLE\_CERTIFICATE (base64 of the .p12), APPLE\_CERTIFICATE\_PASSWORD and APPLE\_SIGNING\_IDENTITY.
- Notarization: prefer an App Store Connect API key (APPLE\_API\_ISSUER, APPLE\_API\_KEY, APPLE\_API\_KEY\_PATH); an Apple ID with an app-specific password also works. Sign and notarize the final DMG too (`xcrun notarytool submit --wait`, then `xcrun stapler staple`). Verify with `spctl -a -vvv` and `xcrun stapler validate`. Check every name against the current Tauri and Apple docs.
- Before the owner joins the Apple Developer Program ($99 a year): use ad-hoc signing (signingIdentity “-”) for test builds. Users must still try to open the app once, then click Open Anyway in System Settings > Privacy & Security; since macOS Sequoia, Control-click > Open no longer bypasses this. Put a short first-launch guide with screenshots on the download page.
- Updates: Tauri’s updater plugin, which handles both the Mac app and .deb installs, with its own signing key (TAURI\_SIGNING\_PRIVATE\_KEY, separate from Apple’s) and update files in the public releases repository. Opt-in, checked at most once a day, never interrupting typing. Installing a .deb update needs administrator rights, so tell the user about the password prompt before it appears.
- Versions follow semantic versioning, with a CHANGELOG.md written for people.
- README: what the app does, a screenshot, download links and install steps for Mac and Pop!\_OS, how to build from source, and the backup format.

## How to work

Build in seven phases. Finish each one completely (code, tests, screenshots) before starting the next, then stop and report.

1. Foundations: the Tauri 2 and Svelte 5 project, design tokens and fonts, the window with its unified toolbar, native menus, the platform interface with both implementations, SQLite setup, and CI producing an unsigned universal DMG and the Linux .deb. Done when the CI-built .deb installs and opens on Pop!\_OS and the CI-built DMG installs and opens on a Mac.
2. Typing: the engine with its tests, the typing screen on a built-in sample page, caret styles, live stats, error modes, idle pause and the results card. Done when a page can be typed in every error mode and the numbers match hand-checked examples.
3. Import and library: the EPUB importer, then TXT, then PDF, each with fixtures; clean-up; pagination; covers; the shelf; drag and drop, ⌘O and Open With; duplicate detection; library folders. Done when every fixture imports correctly and a 3 MB EPUB meets its budget.
4. Books and progress: the book page, chapter rows and page grid, resume, skipped chapters, page history and Recent. Done when progress survives quitting, relaunching and changing the page length.
5. Stats and motivation: charts, the practice calendar, personal bests, weak keys and words, drills, levels, achievements, streaks and the typing test.
6. Free classics: the starter shelf with credits, and Project Gutenberg search and download that follow its rules.
7. Polish and release: themes, settings, an accessibility pass, a performance pass against the budgets, the app icon, the DMG window, Pop!\_OS package checks, signing, notarization, the updater and the README.

At each checkpoint, report in under 200 words: what was built, exact steps to try it, screenshots of new or changed screens, test results, and any decisions or open questions. Then wait for a go-ahead.

Ask before changing a fixed decision, adding a dependency that is large or ships native code, collecting any data, or doing anything that costs money. Otherwise decide, note it in ARCHITECTURE.md, and keep going. Never say something works without running it.

## Definition of done

The app is finished when all of these are true:

- Someone with no technical background can download the DMG, drag the app to Applications, open it with no security block (signed build), drop in a book and start typing within one minute.
- On Pop!\_OS 24.04 or 26.04, someone can download the .deb, double-click it, install it from the COSMIC Store, open Pagewright from the app launcher and start typing within one minute.
- EPUB, PDF (with text) and TXT files from Standard Ebooks, Project Gutenberg and DRM-free stores import cleanly; locked and scanned files get a clear explanation.
- Typing feels instant and calm, and every number on screen is correct and explained in a tooltip.
- Progress and statistics survive quitting, updating and restoring a backup, including a backup moved between Mac and Pop!\_OS.
- All tests pass in CI, the performance budgets are met on an Apple Silicon Mac and a typical Pop!\_OS laptop, and there are no console errors or warnings.
- Nothing in the interface or the code matches the list in Avoiding AI slop.
