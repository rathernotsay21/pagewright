# Architecture

BUILD_BRIEF.md is the source of truth. This file records the choices the brief left open, one line each, and why each dependency is here.

## Layout

- `src/lib/app`: commands, shortcuts, settings and the app chrome (toolbar, Linux menu button, dialogs).
- `src/lib/platform`: the only code that talks to Tauri. `types.ts` is the interface; `tauri.ts` is the app, `memory.ts` backs browser previews and screen tests.
- `src/lib/ui`: design tokens, bundled fonts and small primitives.
- `src/lib/engine`: the typing engine, plain TypeScript with no interface code: character matching, building a page from paragraphs, and `TypingSession`, which owns states, the clock and the numbers.
- `src/lib/stats`: how numbers are shown.
- `src/screens`: one component per section; `src/screens/typing` is the typing screen.
- `src-tauri`: the window, the macOS menu (`menu.rs`) and the SQLite file (`storage.rs`).
- `tests/screens`: Playwright tests against the dev server with the in-memory platform. Pictures land in `test-results/screens`; CI uploads them.

## Decisions

- App identifier is `io.github.rathernotsay21.pagewright`, from the repository's address; it names the data folder, so change it before the first public release or never.
- The data file is `library.sqlite3` in the app data folder; schema changes are numbered migrations tracked with `PRAGMA user_version`, and a file from a newer version is refused rather than damaged.
- Settings are stored as JSON text per key; the interface validates them and falls back to defaults, so a damaged value never stops the app.
- macOS gets the native menu bar from Rust; Linux gets the same commands from a toolbar menu button, with shortcuts handled in the page. Command ids are shared and a unit test keeps the two lists equal.
- Mac menu titles use Title Case and Linux labels use sentence case, following each system's own conventions.
- Full screen is ⌃⌘F on a Mac (the system's own menu item) and F11 on Linux, where F11 is what people expect.
- Window size, position and maximized state are remembered; full screen and visibility are not, so the app never reopens hidden or covering the screen.
- Browser previews read `?os=linux|macos&theme=paper|sepia|ink` so every screen can be checked on either system and theme without the app shell.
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
- Until the importer arrives, the typing screen uses three hand-split pages from Alice's Adventures in Wonderland, chapter I (public domain).
- The app icon is a first version (open book with a caret); Phase 7 refines it on Apple's icon template.

## Dependencies

- `@tauri-apps/api`, `@tauri-apps/plugin-window-state` / `tauri`, `tauri-plugin-window-state`: the app shell and remembering the window, as the brief specifies.
- `svelte`, `vite`, `@sveltejs/vite-plugin-svelte`, `typescript`: the fixed interface stack.
- `@lucide/svelte`: one consistent outline icon set; each icon is imported on its own so only used icons ship.
- `rusqlite` (bundled SQLite): the fixed storage choice; bundling avoids depending on each system's SQLite version.
- `serde`, `thiserror`: typed command results and errors at the Rust boundary.
- Dev only: `vitest`, `@playwright/test`, `svelte-check`, `eslint` with `typescript-eslint` and `eslint-plugin-svelte`, `prettier` with `prettier-plugin-svelte`, `@tauri-apps/cli`, `@tsconfig/svelte`, `@types/node`, `globals`, `serde_json` (Rust tests).
- TypeScript stays on 6.0 because `typescript-eslint` doesn't support 7 yet.
- Fonts are vendored from the Fontsource packages (Instrument Sans, Literata, Newsreader, JetBrains Mono, iA Writer Quattro, OpenDyslexic) with their SIL Open Font License texts, rather than kept as npm dependencies.
