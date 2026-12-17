import type {
  Added,
  BookSummary,
  NewBook,
  PageTyped,
  RecentPage,
  StoredBook,
} from '../library/types';
import type { BookFile, OS, Outcome, Platform } from './types';

interface MemoryBook {
  readonly book: NewBook;
  readonly id: number;
  readonly addedAt: number;
  chapters: { title: string; skipped: boolean; text: string }[];
  openedAt: number | null;
  removed: boolean;
  progress: number;
  resetAt: number;
  resume: { chapter: number; offset: number };
}

interface MemoryPage extends PageTyped {
  readonly bookId: number;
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
  const pages: MemoryPage[] = [];
  const ok = <T>(value: T): Promise<Outcome<T>> => Promise.resolve({ ok: true, value });
  const live = (id: number) => books.find((entry) => entry.id === id && !entry.removed);
  let clock = 0;
  // Real times, so Recent can group by day, but always increasing so the shelf's order is certain.
  const now = () => (clock = Math.max(clock + 1, Date.now()));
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
          .map(({ book, chapters, id, addedAt, openedAt, progress }): BookSummary => {
            const body = chapters.filter((chapter) => !chapter.skipped);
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
              progress,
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
      books.push({
        book,
        id,
        addedAt: now(),
        chapters: book.chapters.map((chapter) => ({ ...chapter })),
        openedAt: null,
        removed: false,
        progress: 0,
        resetAt: 0,
        resume: { chapter: 0, offset: 0 },
      });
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
        sourcePath: book.sourcePath,
        addedAt: entry.addedAt,
        resumeChapter: entry.resume.chapter,
        resumeOffset: entry.resume.offset,
        chapters: entry.chapters.map((chapter) => ({ ...chapter })),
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

    finishPage: (page) => {
      const entry = books.find((book) => book.id === page.bookId);
      const finishedAt = now();
      pages.push({
        bookId: page.bookId,
        chapter: page.chapter,
        start: page.start,
        end: page.end,
        finishedAt,
        activeMs: page.activeMs,
        wpm: page.wpm,
        accuracy: page.accuracy,
        mistakes: page.mistakes,
      });
      if (entry) {
        entry.progress = Math.min(1, Math.max(0, page.progress));
        entry.resume = { chapter: page.resumeChapter, offset: page.resumeOffset };
        entry.openedAt = finishedAt;
      }
      return Promise.resolve(done);
    },
    pagesTyped: (bookId) => {
      const resetAt = books.find((book) => book.id === bookId)?.resetAt ?? 0;
      return ok(
        pages
          .filter((page) => page.bookId === bookId && page.finishedAt > resetAt)
          .map((page): PageTyped => ({
            chapter: page.chapter,
            start: page.start,
            end: page.end,
            finishedAt: page.finishedAt,
            activeMs: page.activeMs,
            wpm: page.wpm,
            accuracy: page.accuracy,
            mistakes: page.mistakes,
          })),
      );
    },
    recentPages: (limit) =>
      ok(
        pages
          .flatMap((page): RecentPage[] => {
            const entry = live(page.bookId);
            if (!entry) return [];
            return [
              {
                bookId: page.bookId,
                bookTitle: entry.book.title,
                chapterTitle: entry.chapters[page.chapter]?.title ?? '',
                chapter: page.chapter,
                start: page.start,
                finishedAt: page.finishedAt,
                activeMs: page.activeMs,
                wpm: page.wpm,
                accuracy: page.accuracy,
              },
            ];
          })
          .reverse()
          .slice(0, limit),
      ),
    setResume: (bookId, chapter, offset) => {
      const entry = books.find((book) => book.id === bookId);
      if (entry) entry.resume = { chapter, offset };
      return Promise.resolve(done);
    },
    resetProgress: (bookId) => {
      const entry = books.find((book) => book.id === bookId);
      if (entry) {
        entry.resetAt = now();
        entry.progress = 0;
        entry.resume = { chapter: 0, offset: 0 };
      }
      return Promise.resolve(done);
    },
    setChapterSkipped: (bookId, chapter, skipped, progress) => {
      const entry = books.find((book) => book.id === bookId);
      const target = entry?.chapters[chapter];
      if (entry && target) {
        target.skipped = skipped;
        entry.progress = progress;
      }
      return Promise.resolve(done);
    },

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
  const length = params.get('length');
  if (length !== null) settings['pageLength'] = JSON.stringify(length);
  return { os, settings };
}
