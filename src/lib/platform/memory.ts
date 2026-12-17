import type { Added, BookSummary, NewBook, StoredBook } from '../library/types';
import type { BookFile, OS, Outcome, Platform } from './types';

interface MemoryBook {
  readonly book: NewBook;
  readonly id: number;
  readonly addedAt: number;
  openedAt: number | null;
  removed: boolean;
}

/** A browser File as a book file; browsers don't reveal where it lives. */
function fromBrowser(file: File): BookFile {
  return {
    name: file.name,
    path: undefined,
    read: async () => ({ ok: true, value: new Uint8Array(await file.arrayBuffer()) }),
  };
}

/** The browser's file picker stands in for the system's open dialog. */
function pickFiles(): Promise<BookFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.epub,.pdf,.txt';
    input.hidden = true;
    input.dataset['testid'] = 'book-picker';
    input.addEventListener('change', () => {
      resolve([...(input.files ?? [])].map(fromBrowser));
      input.remove();
    });
    input.addEventListener('cancel', () => {
      resolve([]);
      input.remove();
    });
    document.body.append(input);
    input.click();
  });
}

export interface MemoryPlatformOptions {
  readonly os: OS;
  readonly settings?: Readonly<Record<string, string>>;
}

/** Keeps everything in memory; used for browser previews and screen tests. */
export function createMemoryPlatform(options: MemoryPlatformOptions): Platform {
  const stored = new Map(Object.entries(options.settings ?? {}));
  const done: Outcome<null> = { ok: true, value: null };
  const books: MemoryBook[] = [];
  const ok = <T>(value: T): Promise<Outcome<T>> => Promise.resolve({ ok: true, value });
  const live = (id: number) => books.find((entry) => entry.id === id && !entry.removed);
  let clock = 0;
  // Times only order the shelf here, so a counter keeps previews and tests repeatable.
  const now = () => (clock += 1);
  return {
    os: options.os,
    version: 'preview',
    // A Mac preview looks like the Mac app, but a browser has no menu bar to catch shortcuts.
    menuBar: options.os === 'macos',
    pageShortcuts: true,
    loadSettings: () => Promise.resolve({ ok: true, value: Object.fromEntries(stored) }),
    saveSetting: (key, value) => {
      stored.set(key, value);
      return Promise.resolve(done);
    },
    onMenuCommand: () => Promise.resolve(() => undefined),
    toggleFullscreen: async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    },
    onFullscreenChange: (handler) => {
      const onchange = () => {
        handler(document.fullscreenElement !== null);
      };
      document.addEventListener('fullscreenchange', onchange);
      return Promise.resolve(() => {
        document.removeEventListener('fullscreenchange', onchange);
      });
    },
    quit: () => Promise.resolve(),

    listBooks: () =>
      ok(
        books
          .filter((entry) => !entry.removed)
          .sort((a, b) => (b.openedAt ?? b.addedAt) - (a.openedAt ?? a.addedAt))
          .map(({ book, id, addedAt, openedAt }): BookSummary => {
            const body = book.chapters.filter((chapter) => !chapter.skipped);
            return {
              id,
              title: book.title,
              author: book.author,
              format: book.format,
              hasCover: book.cover !== null,
              addedAt,
              openedAt,
              chapters: body.length,
              characters: body.reduce((sum, chapter) => sum + chapter.text.length, 0),
            };
          }),
      ),
    addBook: (book) => {
      const same = books.find((entry) => entry.book.hash === book.hash);
      if (same) {
        same.removed = false;
        return ok<Added>({ id: same.id, existing: true });
      }
      const id = books.length + 1;
      books.push({ book, id, addedAt: now(), openedAt: null, removed: false });
      return ok<Added>({ id, existing: false });
    },
    loadBook: (id) => {
      const entry = live(id);
      if (!entry) return ok(null);
      const { book } = entry;
      return ok<StoredBook>({
        id,
        title: book.title,
        author: book.author,
        language: book.language,
        description: book.description,
        format: book.format,
        sourceName: book.sourceName,
        addedAt: entry.addedAt,
        chapters: book.chapters,
      });
    },
    bookCover: (id) => ok(books.find((entry) => entry.id === id)?.book.cover ?? new Uint8Array()),
    removeBook: (id) => {
      const entry = books.find((book) => book.id === id);
      if (entry) entry.removed = true;
      return Promise.resolve(done);
    },
    restoreBook: (id) => {
      const entry = books.find((book) => book.id === id);
      if (entry) entry.removed = false;
      return Promise.resolve(done);
    },
    markBookOpened: (id) => {
      const entry = live(id);
      if (entry) entry.openedAt = now();
      return Promise.resolve(done);
    },
    knownBookPaths: () =>
      ok(books.flatMap((entry) => (entry.book.sourcePath ? [entry.book.sourcePath] : []))),

    chooseBookFiles: pickFiles,
    canChooseFolders: false,
    chooseFolder: () => Promise.resolve(undefined),
    booksInFolder: () => Promise.resolve({ ok: true, value: [] }),
    onFilesDropped: (handlers) => {
      let depth = 0;
      const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
      const enter = (event: DragEvent) => {
        if (!hasFiles(event)) return;
        depth += 1;
        handlers.hover(true);
      };
      const over = (event: DragEvent) => {
        if (hasFiles(event)) event.preventDefault();
      };
      const leave = () => {
        depth = Math.max(0, depth - 1);
        if (!depth) handlers.hover(false);
      };
      const drop = (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        depth = 0;
        handlers.hover(false);
        handlers.drop([...(event.dataTransfer?.files ?? [])].map(fromBrowser));
      };
      window.addEventListener('dragenter', enter);
      window.addEventListener('dragover', over);
      window.addEventListener('dragleave', leave);
      window.addEventListener('drop', drop);
      return Promise.resolve(() => {
        window.removeEventListener('dragenter', enter);
        window.removeEventListener('dragover', over);
        window.removeEventListener('dragleave', leave);
        window.removeEventListener('drop', drop);
      });
    },
    onFilesOpened: () => Promise.resolve(() => undefined),
  };
}

/**
 * Browser previews read their starting state from the address, e.g. `?os=linux&theme=ink`,
 * so every screen can be shown on either system and in any theme without the app shell.
 */
export function memoryOptionsFromLocation(
  search: string,
  userAgent: string,
): MemoryPlatformOptions {
  const params = new URLSearchParams(search);
  const requested = params.get('os');
  const os: OS =
    requested === 'linux' || requested === 'macos'
      ? requested
      : userAgent.includes('Mac OS X')
        ? 'macos'
        : 'linux';
  const settings: Record<string, string> = {};
  const theme = params.get('theme');
  if (theme !== null) settings['theme'] = JSON.stringify(theme);
  return { os, settings };
}
