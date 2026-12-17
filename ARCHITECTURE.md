# Architecture

BUILD_BRIEF.md is the source of truth. This file records the choices the brief left open, one line each, and why each dependency is here.

## Layout

- `src/lib/app`: commands, shortcuts, settings and the app chrome (toolbar, Linux menu button, dialogs).
- `src/lib/platform`: the only code that talks to Tauri. `types.ts` is the interface; `tauri.ts` is the app, `memory.ts` backs browser previews and screen tests.
- `src/lib/ui`: design tokens, bundled fonts and small primitives.
- `src/screens`: one component per section.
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
- The app icon is a first version (open book with a caret); Phase 7 refines it on Apple's icon template.

## Dependencies

- `@tauri-apps/api`, `@tauri-apps/plugin-window-state` / `tauri`, `tauri-plugin-window-state`: the app shell and remembering the window, as the brief specifies.
- `svelte`, `vite`, `@sveltejs/vite-plugin-svelte`, `typescript`: the fixed interface stack.
- `@lucide/svelte`: one consistent outline icon set; each icon is imported on its own so only used icons ship.
- `rusqlite` (bundled SQLite): the fixed storage choice; bundling avoids depending on each system's SQLite version.
- `serde`, `thiserror`: typed command results and errors at the Rust boundary.
- Dev only: `vitest`, `@playwright/test`, `svelte-check`, `eslint` with `typescript-eslint` and `eslint-plugin-svelte`, `prettier` with `prettier-plugin-svelte`, `@tauri-apps/cli`, `@tsconfig/svelte`, `@types/node`, `globals`, `serde_json` (Rust tests).
- TypeScript stays on 6.0 because `typescript-eslint` doesn't support 7 yet.
- Fonts are vendored from the Fontsource packages (Instrument Sans, Literata, Newsreader, JetBrains Mono, iA Writer Quattro) with their SIL Open Font License texts, rather than kept as npm dependencies.
