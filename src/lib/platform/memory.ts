import type {
  Added,
  BookSummary,
  Draft,
  DraftSaved,
  NewBook,
  PageTyped,
  RecentPage,
  StoredBook,
} from '../library/types';
import type { KeyTotals } from '../engine/session';
import { bookExtensions } from '../import/book';
import { imageType } from '../library/covers';
import { demoShelf } from '../library/demo';
import { demoPractice } from '../stats/demo';
import type { Earned, Tally, Typed, WeakSpots } from '../stats/types';
import type { BackupSummary, BookFile, OS, Outcome, Platform } from './types';

interface MemoryBook {
  book: NewBook;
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
  readonly characters: number;
  readonly correct: number;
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
function pickFiles(
  accept = bookExtensions.map((extension) => `.${extension}`).join(),
  multiple = true,
): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = multiple;
    input.accept = accept;
    input.hidden = true;
    input.dataset['testid'] = multiple ? 'book-picker' : 'picture-picker';
    input.addEventListener('change', () => {
      resolve([...(input.files ?? [])]);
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
  /** Typing done before, for previews and tests of the statistics screen. */
  readonly practice?: { readonly history: readonly Typed[]; readonly weak: WeakSpots };
  /** `offline` previews the free classics screen without a connection. */
  readonly web?: 'online' | 'offline';
  /** The version running, or "preview". */
  readonly version?: string;
  /** A newer version for the update check to find. */
  readonly update?: string;
  /** A store's copy (Snap Store or Microsoft Store), which leaves updates to the store. */
  readonly store?: boolean;
  /** A library file that can't be read, until a backup is restored. */
  readonly damaged?: boolean;
  /** Books already on the shelf, in the order they were added. */
  readonly books?: readonly NewBook[];
}

/** What the preview asked of the web, for screen tests to check (development only). */
export interface PreviewWebLog {
  readonly fetched: string[];
  readonly opened: string[];
  /** Update checks made, and versions installed. */
  readonly updates: { checks: number; readonly installed: string[] };
}

/** What the preview's newer version changed, as a CHANGELOG entry. */
export const previewUpdateNotes =
  '- Stats load faster with years of practice\n- Fixed: Ctrl+F in a long library';

/** Keeps everything in memory; used for browser previews and screen tests. */
export function createMemoryPlatform(options: MemoryPlatformOptions): Platform {
  const stored = new Map(Object.entries(options.settings ?? {}));
  const done: Outcome<null> = { ok: true, value: null };
  const books: MemoryBook[] = [];
  const pages: MemoryPage[] = [];
  const drafts: (DraftSaved & { updatedAt: number })[] = [];
  const runs: Typed[] = (options.practice?.history ?? []).filter((typed) => typed.kind !== 'page');
  const earlierPages = (options.practice?.history ?? []).filter((typed) => typed.kind === 'page');
  const keyTotals = new Map(options.practice?.weak.keys.map(([key, t]) => [key, { ...t }]));
  const pairTotals = new Map(options.practice?.weak.pairs.map(([key, t]) => [key, { ...t }]));
  const wordMisses = new Map(
    options.practice?.weak.words.map(({ word, misses }) => [word, { misses, at: 0 }]),
  );
  const earned: Earned[] = [];
  /** Pages finished before this stop counting in statistics (Reset statistics). */
  let statsResetAt = 0;
  /** Whether a restore has kept the library it replaced. */
  let keptLibrary = false;
  let damaged = options.damaged ?? false;
  const unreadable = {
    ok: false,
    error: { kind: 'damaged', message: 'file is not a database' },
  } as const;
  const web = options.web ?? 'online';
  const webCache = new Map<string, { body: string; at: number }>();
  const log: PreviewWebLog = { fetched: [], opened: [], updates: { checks: 0, installed: [] } };
  const { fetched, opened, updates } = log;
  if (import.meta.env.DEV && typeof window !== 'undefined')
    (window as unknown as { pagewrightWeb?: PreviewWebLog }).pagewrightWeb = log;
  const addTotals = (into: Map<string, KeyTotals>, from: Tally['keys']) => {
    for (const [key, totals] of from) {
      const had = into.get(key);
      into.set(
        key,
        had
          ? {
              attempts: had.attempts + totals.attempts,
              misses: had.misses + totals.misses,
              timedMs: had.timedMs + totals.timedMs,
              timedAttempts: had.timedAttempts + totals.timedAttempts,
            }
          : { ...totals },
      );
    }
  };
  const sameRange = (
    a: { bookId: number; chapter: number; start: number; end: number },
    b: { bookId: number; chapter: number; start: number; end: number },
  ) => a.bookId === b.bookId && a.chapter === b.chapter && a.start === b.start && a.end === b.end;
  const dropDrafts = (keep: (draft: DraftSaved) => boolean) => {
    const kept = drafts.filter(keep);
    drafts.splice(0, drafts.length, ...kept);
  };
  const ok = <T>(value: T): Promise<Outcome<T>> => Promise.resolve({ ok: true, value });
  const summary = (madeAt: number): BackupSummary => ({
    books: books.filter((entry) => !entry.removed).length,
    pagesTyped: earlierPages.length + pages.length,
    madeAt,
  });
  const live = (id: number) => books.find((entry) => entry.id === id && !entry.removed);
  let clock = 0;
  // Real times, so Recent can group by day, but always increasing so the shelf's order is certain.
  const now = () => (clock = Math.max(clock + 1, Date.now()));
  const platform: Platform = {
    os: options.os,
    version: options.version ?? 'preview',
    // A Mac preview looks like the Mac app, but a browser has no menu bar to catch shortcuts.
    menuBar: options.os === 'macos',
    pageShortcuts: true,
    updatesItself: !options.store,
    loadSettings: () =>
      Promise.resolve(damaged ? unreadable : { ok: true, value: Object.fromEntries(stored) }),
    saveSetting: (key, value) => {
      stored.set(key, value);
      return Promise.resolve(done);
    },
    onMenuCommand: () => Promise.resolve(() => undefined),
    toggleFullscreen: async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    },
    setBackground: () => Promise.resolve(),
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

    listBooks: () => {
      if (damaged) return Promise.resolve(unreadable);
      return ok(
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
              sourcePath: book.sourcePath,
              sourceUrl: book.sourceUrl,
              chapters: body.length,
              characters: body.reduce((sum, chapter) => sum + chapter.text.length, 0),
              progress,
            };
          }),
      );
    },
    addBook: (book) => {
      const same = books.find((entry) => entry.book.hash === book.hash);
      if (same) {
        same.removed = false;
        if (book.sourceUrl !== null) same.book = { ...same.book, sourceUrl: book.sourceUrl };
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
        sourceUrl: book.sourceUrl,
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
        characters: page.characters,
        correct: page.correct,
      });
      dropDrafts((draft) => !sameRange(draft, page));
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
        [
          ...pages.map((page) => ({ ...page, at: page.finishedAt, finished: true })),
          ...drafts.map((draft) => ({ ...draft, at: draft.updatedAt, finished: false })),
        ]
          .sort((a, b) => b.at - a.at)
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
                finishedAt: page.at,
                activeMs: page.activeMs,
                wpm: page.wpm,
                accuracy: page.accuracy,
                finished: page.finished,
              },
            ];
          })
          .slice(0, limit),
      ),
    saveDraft: (draft) => {
      const updatedAt = now();
      dropDrafts((other) => !sameRange(other, draft));
      drafts.push({ ...draft, updatedAt });
      const entry = books.find((book) => book.id === draft.bookId);
      if (entry) {
        entry.resume = { chapter: draft.chapter, offset: draft.start };
        entry.openedAt = updatedAt;
      }
      return Promise.resolve(done);
    },
    drafts: (bookId) =>
      ok(
        drafts
          .filter((draft) => draft.bookId === bookId)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((draft): Draft => ({
            chapter: draft.chapter,
            start: draft.start,
            end: draft.end,
            updatedAt: draft.updatedAt,
            typed: draft.typed,
            state: draft.state,
          })),
      ),
    clearDraft: (bookId, chapter, start, end) => {
      dropDrafts((draft) => !sameRange(draft, { bookId, chapter, start, end }));
      return Promise.resolve(done);
    },
    setResume: (bookId, chapter, offset) => {
      const entry = books.find((book) => book.id === bookId);
      if (entry) entry.resume = { chapter, offset };
      return Promise.resolve(done);
    },
    resetProgress: (bookId) => {
      const entry = books.find((book) => book.id === bookId);
      if (entry) {
        entry.resetAt = now();
        dropDrafts((draft) => draft.bookId !== bookId);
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

    addTally: (tally) => {
      addTotals(keyTotals, tally.keys);
      addTotals(pairTotals, tally.pairs);
      const at = now();
      for (const word of tally.missedWords) {
        wordMisses.set(word, { misses: (wordMisses.get(word)?.misses ?? 0) + 1, at });
      }
      return Promise.resolve(done);
    },
    weakSpots: () =>
      ok<WeakSpots>({
        keys: [...keyTotals].sort(([a], [b]) => (a < b ? -1 : 1)),
        pairs: [...pairTotals].sort(([a], [b]) => (a < b ? -1 : 1)),
        words: [...wordMisses]
          .sort(([a, x], [b, y]) => y.misses - x.misses || y.at - x.at || (a < b ? -1 : 1))
          .slice(0, 40)
          .map(([word, { misses }]) => ({ word, misses })),
      }),
    addRun: (run) => {
      runs.push({
        kind: run.kind,
        bookId: run.bookId,
        detail: run.seconds,
        finishedAt: now(),
        activeMs: run.activeMs,
        characters: run.characters,
        correct: run.correct,
        wpm: run.wpm,
        accuracy: run.accuracy,
      });
      return Promise.resolve(done);
    },
    history: () =>
      ok<Typed[]>(
        [
          ...earlierPages,
          ...pages.map((page): Typed => ({
            kind: 'page',
            bookId: page.bookId,
            detail: page.chapter,
            finishedAt: page.finishedAt,
            activeMs: page.activeMs,
            characters: page.characters,
            correct: page.correct,
            wpm: page.wpm,
            accuracy: page.accuracy,
          })),
          ...runs,
        ]
          .filter((typed) => typed.kind !== 'page' || typed.finishedAt >= statsResetAt)
          .sort((a, b) => a.finishedAt - b.finishedAt),
      ),
    achievements: () => ok([...earned]),
    earn: (id) => {
      if (earned.some((entry) => entry.id === id)) return ok(false);
      earned.push({ id, earnedAt: now() });
      return ok(true);
    },
    resetStats: () => {
      statsResetAt = now();
      runs.splice(0);
      keyTotals.clear();
      pairTotals.clear();
      wordMisses.clear();
      earned.splice(0);
      return Promise.resolve(done);
    },

    // A browser can't write files, so backups only report what they would hold; a restore keeps
    // nothing and the preview starts over when the app reloads after it.
    libraryFiles: () => ok({ dataFile: null, keptLibrary }),
    backUp: () => ok<BackupSummary | null>(summary(Date.now())),
    chooseBackup: () =>
      ok({
        path: '/backups/pagewright-backup.backup',
        name: 'pagewright-backup.backup',
        summary: summary(Date.now() - 7 * 24 * 60 * 60 * 1000),
      }),
    restoreBackup: () => {
      const damagedKept = damaged ? 'library-damaged.sqlite3' : null;
      keptLibrary = !damaged;
      damaged = false;
      return ok({ summary: summary(Date.now()), damagedKept });
    },
    undoRestore: () => ok({ summary: summary(Date.now()), damagedKept: null }),

    chooseBookFiles: async () => (await pickFiles()).map(fromBrowser),
    canChooseFolders: false,
    chooseFolder: () => Promise.resolve(undefined),
    booksInFolder: () => Promise.resolve({ ok: true, value: [] }),
    chooseCover: async (bookId) => {
      const [file] = await pickFiles('image/jpeg,image/png,image/gif,image/webp', false);
      if (!file) return { ok: true, value: false };
      // The same check as the app: the bytes decide, not the name.
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = imageType(bytes);
      if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(type))
        return {
          ok: false,
          error: {
            kind: 'not-an-image',
            message:
              'That file isn’t a picture Pagewright can use. Choose a JPEG, PNG, GIF or WebP image.',
          },
        };
      const entry = books.find((book) => book.id === bookId);
      if (entry) entry.book = { ...entry.book, cover: bytes, coverType: type };
      return { ok: true, value: true };
    },
    canReveal: false,
    revealFile: () => Promise.resolve(done),
    // A browser page can't paste for the person; Ctrl+V still works.
    paste: () => Promise.resolve(),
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

    readStarter: async (file) => {
      if (!import.meta.env.DEV) return { ok: false, error: { kind: 'missing', message: file } };
      return (await import('./preview-web')).previewStarter(file);
    },
    fetchFromWeb: async (url) => {
      fetched.push(url);
      if (web === 'offline' || !import.meta.env.DEV)
        return { ok: false, error: { kind: 'offline', message: 'No connection' } };
      return (await import('./preview-web')).previewFetch(url);
    },
    cachedWebPage: (url, maxAgeMs) => {
      const saved = webCache.get(url);
      return ok(saved && now() - saved.at <= maxAgeMs ? saved.body : null);
    },
    cacheWebPage: (url, body) => {
      webCache.set(url, { body, at: now() });
      return Promise.resolve(done);
    },
    openLink: (url) => {
      opened.push(url);
      return Promise.resolve(done);
    },
    checkForUpdate: () => {
      updates.checks += 1;
      if (web === 'offline')
        return Promise.resolve({ ok: false, error: { kind: 'offline', message: 'No connection' } });
      const version = options.update;
      return Promise.resolve({
        ok: true,
        value: version === undefined ? null : { version, notes: previewUpdateNotes },
      });
    },
    // Counts up as a download would, then stops where the app would restart.
    installUpdate: async (onprogress) => {
      const version = options.update;
      if (version === undefined)
        return { ok: false, error: { kind: 'failed', message: 'No update to install.' } };
      const total = 4;
      for (let downloaded = 1; downloaded <= total; downloaded += 1) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        onprogress({ kind: 'downloading', downloaded, total });
      }
      onprogress({ kind: 'installing' });
      updates.installed.push(version);
      return done;
    },
  };
  for (const book of options.books ?? []) void platform.addBook(book);
  return platform;
}

/**
 * Browser previews read their starting state from the address, e.g. `?os=linux&theme=ink`,
 * so every screen can be shown on any system and in any theme without the app shell.
 */
export function memoryOptionsFromLocation(
  search: string,
  userAgent: string,
): MemoryPlatformOptions {
  const params = new URLSearchParams(search);
  const requested = params.get('os');
  const os: OS =
    requested === 'linux' || requested === 'macos' || requested === 'windows'
      ? requested
      : userAgent.includes('Mac OS X')
        ? 'macos'
        : userAgent.includes('Windows NT')
          ? 'windows'
          : 'linux';
  const settings: Record<string, string> = {};
  const theme = params.get('theme');
  if (theme !== null) settings['theme'] = JSON.stringify(theme);
  const length = params.get('length');
  if (length !== null) settings['pageLength'] = JSON.stringify(length);
  // ?practice=demo fills in months of typing, to preview the statistics screen;
  // ?practice=years fills in three years, for speed tests.
  const filled = params.get('practice');
  const practice =
    filled === 'demo'
      ? demoPractice(Date.now())
      : filled === 'years'
        ? demoPractice(Date.now(), 3 * 365)
        : undefined;
  // ?shelf=300 starts with that many books, for speed tests.
  const shelf = Number(params.get('shelf') ?? 0);
  // ?web=offline shows the free classics screen as it is without a connection.
  const offline = params.get('web') === 'offline';
  // ?starter=hidden starts with the bundled classics hidden.
  if (params.get('starter') === 'hidden') settings['showStarterShelf'] = 'false';
  // Previews start with an empty library; ?welcome=alice starts as a first launch does, with Alice added.
  if (params.get('welcome') !== 'alice') settings['welcomeBookAdded'] = 'true';
  // ?folders=/a,/b starts with these library folders, to preview the Library folders dialog.
  const folders = params.get('folders');
  if (folders !== null) settings['libraryFolders'] = JSON.stringify(folders.split(','));
  // Previews don't ask about updates; ?updates=ask shows the Library's question,
  // ?updates=on starts with the daily check on.
  const updates = params.get('updates');
  if (updates !== 'ask') settings['updatesAsked'] = 'true';
  if (updates === 'on') settings['checkForUpdates'] = 'true';
  // ?found=0.6.26 starts as after a check that found that version, a minute ago.
  const found = params.get('found');
  if (found !== null) {
    settings['foundUpdate'] = JSON.stringify({ version: found, notes: previewUpdateNotes });
    settings['lastUpdateCheck'] = String(Date.now() - 60_000);
  }
  // ?version=0.6.25 says that version is running.
  const version = params.get('version');
  // ?update=0.6.26 has the update check find that version.
  const update = params.get('update');
  return {
    os,
    settings,
    // ?library=damaged starts with a library file that can't be read.
    ...(params.get('library') === 'damaged' ? { damaged: true } : {}),
    ...(practice ? { practice } : {}),
    ...(offline ? { web: 'offline' as const } : {}),
    ...(version !== null ? { version } : {}),
    ...(update !== null ? { update } : {}),
    // ?store=snap or ?store=microsoft shows the app as a store's copy.
    ...(['snap', 'microsoft'].includes(params.get('store') ?? '') ? { store: true } : {}),
    ...(shelf > 0 ? { books: demoShelf(shelf) } : {}),
  };
}
