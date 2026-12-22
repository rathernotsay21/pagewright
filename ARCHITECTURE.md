# Architecture

BUILD_BRIEF.md is the source of truth. This file records the choices the brief left open, one line each, and why each dependency is here.

## Layout

- `src/lib/app`: commands, shortcuts, settings and the app chrome (toolbar, Linux menu button, dialogs).
- `src/lib/platform`: the only code that talks to Tauri. `types.ts` is the interface; `tauri.ts` is the app, `memory.ts` backs browser previews and screen tests.
- `src/lib/ui`: design tokens, bundled fonts and small primitives.
- `src/lib/engine`: the typing engine, plain TypeScript with no interface code: character matching, building a page from paragraphs, and `TypingSession`, which owns states, the clock and the numbers.
- `src/lib/stats`: how numbers are shown, and the Stats section's sums: history by day, streaks, bests, levels, achievements, weak spots, drills and test passages, all plain TypeScript, plus the hand-drawn SVG charts.
- `src/lib/import`: the importers (EPUB, PDF, TXT), text clean-up and pagination, all plain TypeScript. `worker.ts` runs them in a Web Worker; `importer.ts` is the window's side of it.
- `src/lib/classics`: the free classics: the bundled starter shelf (`starter.ts`), the Project Gutenberg catalog behind a small `Catalog` interface (`catalog.ts`, `opds.ts`) and the search's state (`browse.svelte.ts`).
- `src/lib/library`: adding books (`add.ts`), the shelf's state (`shelf.svelte.ts`), the reading model (`reading.ts`), covers and the library's components.
- `src/screens`: one component per section; `src/screens/typing` is the typing screen.
- `src-tauri`: the window, the macOS menu (`menu.rs`), the SQLite file (`storage.rs`), books (`books.rs`), practice totals (`stats.rs`), reading files and folders from disk (`files.rs`) and the free classics' files, catalog cache and source links (`classics.rs`). `src-tauri/classics` holds the bundled books.
- `tests/screens`: Playwright tests against a development build served by `vite preview` (not the dev server, whose on-demand compiling made cold CI runs time out), with the in-memory platform. Pictures land in `test-results/screens`; CI uploads them.

## Decisions

- App identifier is `io.github.rathernotsay21.pagewright`, from the repository's address; it names the data folder, so change it before the first public release or never.
- The data file is `library.sqlite3` in the app data folder; schema changes are numbered migrations tracked with `PRAGMA user_version`, and a file from a newer version is refused rather than damaged.
- Settings are stored as JSON text per key; the interface validates them and falls back to defaults, so a damaged value never stops the app.
- macOS gets the native menu bar from Rust; Linux gets the same commands from a toolbar menu button, with shortcuts handled in the page. Command ids are shared and a unit test keeps the two lists equal.
- Mac menu titles use Title Case and Linux labels use sentence case, following each system's own conventions.
- Full screen is ⌃⌘F on a Mac (the system's own menu item) and F11 on Linux, where F11 is what people expect.
- Window size, position and maximized state are remembered; full screen and visibility are not, so the app never reopens hidden or covering the screen.
- Browser previews read `?os=linux|macos&theme=ink|paper|sepia|slate|terminal` so every screen can be checked on either system and theme without the app shell.
- Themes: five token blocks in `tokens.css`, listed in `themes` in `settings.ts`. Ink is the default and the app no longer follows the system appearance (an old `system` setting reads as Ink). Choosing a theme also picks its reading font (`themeFonts`: Terminal picks JetBrains Mono, the others Instrument Sans), as an ordinary font setting the reader can change afterwards. Every theme's text colors are checked for WCAG AA in `tokens.test.ts`.
- Screen tests run with reduced motion so pictures show screens at rest; they assert behavior and save pictures for review rather than pixel-compare, since fonts render slightly differently across Chromium builds.
- The interface build targets Safari 16, the WebKit in macOS 13.
- Only upright font files ship (no italics anywhere), in Latin, Latin Extended and Vietnamese subsets where the font has them.
- Typing goes through one hidden, always-focused textarea that sits under the caret, so the system's input methods (dead keys, Vietnamese, Chinese) place their candidate windows there. Input is read from `beforeinput`; composed text is typed once, when composition ends. A Telex-style input method that edits text without a composition shows only its final letters, which the engine treats as typed.
- The page is rendered once per page; each keystroke updates only the characters it changed (`data-s` and text), not the whole page, so long pages stay fast.
- Words are kept whole with `nowrap`, and lines break only after a space, so no line starts with a space.
- Matching compares Unicode NFC forms; straight and curly quotes, and the dashes (- – — and kin), count as the same key. "Ignore accents" and "Ignore capitals" widen that further.
- WPM is correct characters ÷ 5 per minute of active time; accuracy is correct keystrokes ÷ all keystrokes, so fixed mistakes still count. A gap between keys counts toward active time only up to the idle limit, so a pause costs at most that many seconds.
- Fix-words mode refuses the space (or break) after a word with a mistake, and a finished word can't be reopened; stop mode keeps the caret on a wrong key until the right one.
- Rule settings (mistakes, accents, capitals, punctuation, new paragraph key) apply from the next page once typing has started, so a page's numbers always come from one set of rules.
- The sample (three hand-split pages from Alice's Adventures in Wonderland, chapter I) stays for an empty library; books are paged by the paginator.
- An imported book is a title, author, language, description, optional cover and chapters; a chapter is paragraphs, and a `\n` inside a paragraph is a line break (verse). Stored chapter text is the paragraphs joined by a blank line, so pages (and, in Phase 4, progress) are character ranges into it.
- Pages aim for 500, 900 or 1,600 characters and end within 30% of that: at a paragraph break if one is near, else after a sentence, else between words. No page crosses a chapter or splits a word, and a last bit under 30% of a page joins the page before it. Changing the page length keeps the reader on the page that holds where they were. The brief's 1,400 standard was cut to 900 in 0.5.1 because the page arrows fell below a large window; at 900 a page and its arrows fit in an 800-pixel-tall window at the default text size.
- Headings are typed: a chapter's heading becomes its title (shown in the typing bar) and also its first paragraph, so the chapter's first page starts with it. Migration 3 adds the heading to chapters imported by 0.3.0, which left it out.
- Progress is the finished pages since the last reset, each kept as a character range in its chapter (`pages_typed`). Ranges are merged, and a gap of only whitespace between them counts as typed, so a page is done when its text lies inside one merged range. Because ranges don't depend on the page length, changing it keeps both the reader's place and what's done.
- A book's share typed is its typed characters ÷ the characters of its unskipped chapters. The interface works it out and stores it on the book (`books.progress`) whenever a page is finished, a chapter is skipped or progress is reset, so the shelf can draw cover lines without loading books.
- The place to pick up from is a chapter and an offset (`resume_chapter`, `resume_offset`), saved when a page is shown and moved to the next page when one is finished. Continue goes there, or to the first untyped page after it.
- A page part-way typed is saved after every keystroke as a draft (`page_drafts`, one per book and page range): a snapshot of the typing engine (each character's state, what was typed in place of wrong ones, counts, key timings and active time). Reopening the page restores it with the clock stopped until the next key, so time away never counts. Saves go one at a time, and a save still waiting is replaced by a newer one, so fast typing never queues up writes. Finishing or restarting the page, or resetting the book, drops its draft. A draft belongs to its exact range, so after a page-length change the page starts fresh (switching back finds the draft again).
- Recent lists finished pages and pages part-way typed, so a book shows there from its first keystroke.
- Reset progress records the time (`progress_reset_at`) rather than deleting pages, so typed pages stay for statistics and only progress starts again.
- Clicking a cover opens the book's page; Continue, a chapter row or a page square starts typing. The library's Continue strip shows the book opened last.
- The results card compares a page with the reader's average in that book before it, weighted by typing time.
- Front and back matter (cover, title page, contents, copyright, licence, the Gutenberg header and footer) is kept but marked skipped, so it is never paged; footnote markers, page numbers and note references are dropped.
- EPUB chapters come from the table of contents, so a Gutenberg file holding several chapters is split at its anchors, and a file the contents doesn't name continues the chapter before it. DRM is detected from `encryption.xml` or `sinf.xml`; font obfuscation alone is not DRM.
- PDF text is rebuilt from positioned runs: running heads and page numbers that repeat on many pages are removed; two columns are read left then right when at least five lines sit in each half; a hyphen at a line end is removed only when the joined word occurs elsewhere in the book. A PDF with almost no text on most pages is reported as scanned.
- TXT is decoded as UTF-8 (or UTF-16 with a byte-order mark), else Windows-1252. Hard-wrapped lines are rejoined when the text is wrapped near one width; short, indented runs stay as verse. Without a Gutenberg header, a short opening line before the first chapter is the title, and a "by …" line the author.
- Books are identified by a SHA-256 of the file: adding the same file again opens the book already on the shelf, and adding it after removing it brings the old one back.
- Removing a book hides it (`removed_at`) so Undo can bring it back; removed books stay out of library-folder scans.
- Library folders are scanned at launch (6 levels deep, up to 5,000 files, hidden folders skipped); only files whose paths aren't already known are imported.
- Generated covers pick a cloth color from the title and author, so a book always looks the same; every ink passes 7:1 contrast on its cloth.
- Files are read in Rust and handed to the window as bytes, so the window needs no file-system permissions; the dialog plugin only returns paths.
- Opening files: on Linux the `.deb` registers Pagewright for EPUB, PDF and plain text (as an alternative, never the default), and a second launch passes its files to the running window (single-instance plugin). On a Mac, Finder's open events arrive through `RunEvent::Opened`.
- The webview's own right-click menu is turned off in `src/lib/ui/contextmenu.ts` (it offered browser items such as Save image as); search and text boxes keep it for cut, copy and paste. Books get their own menu (`BookMenu.svelte`).
- Show file in folder runs the system's own tool instead of adding the opener plugin: `open -R` on a Mac, and on Linux the freedesktop `FileManager1.ShowItems` call through `gdbus` (COSMIC Files, Nautilus and Dolphin select the file), falling back to `xdg-open` on the folder.
- Changed covers are read in Rust, checked by their first bytes (JPEG, PNG, GIF or WebP, up to 20 MB) and stored in the book's row like imported covers.
- Statistics are worked out in the interface from the raw history (finished pages and runs, each with its time), so days, streaks and the calendar follow the computer's local time, and a change of time zone never rewrites the past.
- Only book pages count toward the daily goal; tests and drills count toward time and speed but not the streak. Today stays open: a streak counts from yesterday until today's goal is met.
- Weak spots are running totals (`key_stats`, `pair_stats`, `word_stats`) added after each page or run, so they cost nothing to show and need no per-keystroke log. A key needs 20 tries before it is colored; letter pairs need 10.
- The level comes from all correct characters: level n starts at 2,000 × (n − 1)², so early levels come quickly and later ones take longer.
- Achievements are checked after each page, test, drill and at launch; the database keeps when each was earned, and the note shows once. It appears on the results card that earned it or on a section, never while a page is being typed.
- A typing test is a passage from a random book (weighted by chapter length, skipping skipped chapters), long enough for a fast typist at that length; the sample is used when the library is empty. The clock starts on the first key and never pauses for idling.
- Charts are SVG drawn by hand in Svelte, so no chart library is added.
- The starter shelf is 30 Project Gutenberg books and five papers bundled as resources (9 MB), so they add without a connection. Gutenberg's own EPUBs are kept unchanged, which the Project Gutenberg License allows; `starter.ts` gives each its shelf title and author because the files spell them for catalogs. Two papers aren't on Gutenberg: the Bitcoin paper (bitcoin.org, MIT license) and Bush's _Science, the Endless Frontier_ (a 1945 US government report, public domain), rebuilt as an EPUB from the NSF's reprint without its appendices. Einstein's 1905 paper became his 1920 book _Relativity_ because the paper's equations can't be typed, and _The Metamorphosis_ became _The Call of the Wild_ because Gutenberg's only English translation is still under copyright.
- Starter-shelf cover art is cut from each bundled EPUB's own cover by `scripts/starter-covers.py` into `<name>-cover.jpg` beside it (360 × 540 at most, 1.4 MB in all), so the shelf shows covers without opening 30 EPUBs. The images are the EPUBs' own, so they carry the same terms: scans of public-domain editions, or art the transcriber placed in the public domain. Where an EPUB's cover is only Gutenberg's generated placeholder, the book gets no cover file and is added without that cover (`BookAbout.plainCover`), so it shows Pagewright's generated cover on the shelf and in the library alike.
- A book from a free library records the page it came from (`books.source_url`, migration 6). Book info shows it with a note on what was changed, and the link opens in the browser through Rust, which allows only the libraries' own sites.
- Gutenberg ebooks often put a title page or a part's name in a file of their own. Short ones before the first real chapter are skipped; a numbered heading on its own later is typed as the start of the chapter after it; transcriber's notes and Gutenberg's cover-art line are left out.
- Search uses Project Gutenberg's OPDS 1 feed (`/ebooks/search.opds/`), sorted by downloads. Words are narrowed with Gutenberg's own prefixes (`t.` title, `a.` author, `l.` language). Audiobooks are left out of results by the small icon Gutenberg gives each result's kind, the feed's only sign of one; if that icon changes, an audiobook shows again and its download fails with a clear message. XML OPDS is due to retire in 2027, so everything Gutenberg-specific sits behind `Catalog` and a new feed means a new implementation of it, not new screens.
- Gutenberg asks programs to name themselves, go easy and not mirror the site: requests carry `Pagewright/<version> (+repository address)` as their User-Agent, go one at a time at least half a second apart (covers in a lane of their own, so they never hold up a search), ask for one page of 25 results and the next only when the reader scrolls to the end, and are cached in SQLite (`catalog_cache`: searches for a day, covers for 30 days, anything older dropped). Downloads are the no-images EPUB, one book per click.
- The web is reached through Tauri's HTTP plugin, scoped in the capability file to `https://www.gutenberg.org/*`; the window itself still can't make requests (`connect-src` stays local).
- The app icon (open book with a typing caret) comes in two cuts, with sources in `design/icons/`: the Mac one sits on Apple's icon grid in `icon.icns` (its 16 and 32 px sizes are in the old `is32` and `il32` formats, because macOS shows PNGs at those sizes as noise), the Linux one fills more of its tile and ships in every hicolor size from 16 to 512 px. Tauri makes the first PNG in `bundle.icon` the window icon, so `icons/256x256.png` stays first in that list: GTK silently drops a 512 px window icon (its X property would pass GDK's size cap), and a small one first looks blurry in the task switcher.

## Dependencies

- `@tauri-apps/api`, `@tauri-apps/plugin-window-state` / `tauri`, `tauri-plugin-window-state`: the app shell and remembering the window, as the brief specifies.
- `svelte`, `vite`, `@sveltejs/vite-plugin-svelte`, `typescript`: the fixed interface stack.
- `@lucide/svelte`: one consistent outline icon set; each icon is imported on its own so only used icons ship.
- `rusqlite` (bundled SQLite): the fixed storage choice; bundling avoids depending on each system's SQLite version.
- `serde`, `thiserror`: typed command results and errors at the Rust boundary.
- `fflate`: unzips EPUBs (small, pure JavaScript, works in a worker).
- `htmlparser2` and `domhandler`: parse EPUB XHTML, OPF and NCX inside the worker, where `DOMParser` doesn't exist; forgiving of the broken markup real ebooks contain.
- `pdfjs-dist`: reads PDF text and positions, as the brief specifies; the legacy build, so it runs on Safari 16, loaded only when a PDF is imported.
- `@tauri-apps/plugin-dialog` / `tauri-plugin-dialog`: the system's open and folder dialogs.
- `@tauri-apps/plugin-http` / `tauri-plugin-http` (rustls, no other default features): fetches Project Gutenberg's catalog, covers and books from Rust with a proper User-Agent, which the webview can't set and its content security policy wouldn't allow. Tauri's own plugin, so its network access is limited by the capability file.
- `tauri-plugin-single-instance`: a book opened while Pagewright runs goes to the open window instead of starting a second copy.
- Dev only: `vitest`, `@playwright/test`, `svelte-check`, `eslint` with `typescript-eslint` and `eslint-plugin-svelte`, `prettier` with `prettier-plugin-svelte`, `@tauri-apps/cli`, `@tsconfig/svelte`, `@types/node`, `globals`, `serde_json` (Rust tests).
- TypeScript stays on 6.0 because `typescript-eslint` doesn't support 7 yet.
- Fonts are vendored from the Fontsource packages (Instrument Sans, Literata, Newsreader, JetBrains Mono, iA Writer Quattro, OpenDyslexic) with their SIL Open Font License texts, rather than kept as npm dependencies.
