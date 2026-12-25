import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open, save } from '@tauri-apps/plugin-dialog';
import { fetch as fetchFromWeb } from '@tauri-apps/plugin-http';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { isCommand } from '../app/commands';
import { bookExtensions, formatOf } from '../import/book';
import { luminance } from '../ui/contrast';
import type {
  Added,
  BookSummary,
  Draft,
  PageTyped,
  RecentPage,
  StoredBook,
} from '../library/types';
import type { Earned, Typed, WeakSpots } from '../stats/types';
import type {
  AvailableUpdate,
  BackupSummary,
  BookFile,
  ChosenBackup,
  FileProblem,
  LibraryFiles,
  OS,
  Outcome,
  Platform,
  Restored,
  StorageError,
  UpdateProgress,
  WebProblem,
} from './types';

interface AppInfo {
  os: OS;
  version: string;
  updatesItself: boolean;
}

/** Rust commands reject with a serialized `StorageError` (src-tauri/src/storage.rs). */
function isStorageError(value: unknown): value is StorageError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    'message' in value &&
    (value.kind === 'unavailable' || value.kind === 'damaged' || value.kind === 'failed') &&
    typeof value.message === 'string'
  );
}

function isFileProblem(value: unknown): value is FileProblem {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    'message' in value &&
    typeof value.kind === 'string' &&
    ['missing', 'denied', 'too-large', 'not-a-book', 'not-an-image', 'failed'].includes(
      value.kind,
    ) &&
    typeof value.message === 'string'
  );
}

async function callFiles<T>(
  command: string,
  args: Record<string, unknown>,
): Promise<Outcome<T, FileProblem>> {
  try {
    return { ok: true, value: await invoke<T>(command, args) };
  } catch (error: unknown) {
    return {
      ok: false,
      error: isFileProblem(error) ? error : { kind: 'failed', message: String(error) },
    };
  }
}

const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path;

function fileAt(path: string): BookFile {
  return {
    name: nameOf(path),
    path,
    read: async () => {
      const read = await callFiles<ArrayBuffer>('file_read', { path });
      return read.ok ? { ok: true, value: new Uint8Array(read.value) } : read;
    },
  };
}

/** Dropped paths: book files as they are, folders opened up into the books inside them. */
async function expand(paths: readonly string[]): Promise<BookFile[]> {
  const files: BookFile[] = [];
  for (const path of paths) {
    if (formatOf(path)) {
      files.push(fileAt(path));
      continue;
    }
    const inside = await callFiles<string[]>('folder_books', { path });
    if (inside.ok) files.push(...inside.value.map(fileAt));
  }
  return files;
}

/**
 * Project Gutenberg asks programs to name themselves and give a way to reach their maker.
 * https://www.gutenberg.org/policy/robot_access.html
 */
export const userAgent = (version: string) =>
  `Pagewright/${version} (+https://github.com/rathernotsay21/pagewright)`;

async function fetchBytes(url: string, version: string): Promise<Outcome<Uint8Array, WebProblem>> {
  let response: Response;
  try {
    response = await fetchFromWeb(url, { headers: { 'User-Agent': userAgent(version) } });
  } catch (error: unknown) {
    return { ok: false, error: { kind: 'offline', message: String(error) } };
  }
  if (!response.ok) {
    const message = `${String(response.status)} ${response.statusText}`.trim();
    return {
      ok: false,
      error: { kind: response.status === 404 ? 'missing' : 'refused', message },
    };
  }
  try {
    return { ok: true, value: new Uint8Array(await response.arrayBuffer()) };
  } catch (error: unknown) {
    return { ok: false, error: { kind: 'failed', message: String(error) } };
  }
}

/**
 * A copy installed some other way than from the release's .deb, .rpm, Windows setup or Mac app (a development
 * build, say) finds no update meant for it. That isn't a failure to reach GitHub.
 */
const noUpdateForThisCopy = (message: string) =>
  message.includes('found in the response `platforms` object');

/** The update the last check found, kept to install. */
let found: Update | null = null;

async function checkForUpdate(): Promise<Outcome<AvailableUpdate | null, WebProblem>> {
  try {
    const update = await check({ timeout: 30000 });
    if (found) void found.close();
    found = update;
    return {
      ok: true,
      value: update ? { version: update.version, notes: update.body ?? '' } : null,
    };
  } catch (error: unknown) {
    const message = String(error);
    if (noUpdateForThisCopy(message)) return { ok: true, value: null };
    return { ok: false, error: { kind: 'offline', message } };
  }
}

async function installUpdate(
  onprogress: (progress: UpdateProgress) => void,
): Promise<Outcome<null, WebProblem>> {
  const update = found;
  if (!update) return { ok: false, error: { kind: 'failed', message: 'No update to install.' } };
  let downloaded = 0;
  let total: number | null = null;
  try {
    await update.downloadAndInstall((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? null;
      else if (event.event === 'Progress') downloaded += event.data.chunkLength;
      onprogress(
        event.event === 'Finished'
          ? { kind: 'installing' }
          : { kind: 'downloading', downloaded, total },
      );
    });
  } catch (error: unknown) {
    return { ok: false, error: { kind: 'failed', message: String(error) } };
  }
  // Not reached on Windows: the app closes for the installer, which opens the new version itself.
  await relaunch();
  return { ok: true, value: null };
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await invoke<T>(command, args) };
  } catch (error: unknown) {
    return {
      ok: false,
      error: isStorageError(error) ? error : { kind: 'failed', message: String(error) },
    };
  }
}

export async function createTauriPlatform(): Promise<Platform> {
  const info = await invoke<AppInfo>('app_info');
  const window = getCurrentWindow();
  return {
    os: info.os,
    version: info.version,
    menuBar: info.os === 'macos',
    pageShortcuts: info.os !== 'macos',
    updatesItself: info.updatesItself,
    loadSettings: () => call<Record<string, string>>('settings_load'),
    saveSetting: (key, value) => call<null>('setting_save', { key, value }),
    onMenuCommand: (handler) =>
      listen<string>('menu-command', (event) => {
        if (isCommand(event.payload)) handler(event.payload);
      }),
    toggleFullscreen: async () => {
      await window.setFullscreen(!(await window.isFullscreen()));
    },
    setBackground: async (color) => {
      // Best effort: a refused call leaves the old color, which only shows mid-resize.
      await Promise.allSettled([
        window.setBackgroundColor(color),
        getCurrentWebview().setBackgroundColor(color),
        // Windows draws a light or dark title bar by the system's setting unless it's told.
        ...(info.os === 'windows'
          ? [window.setTheme(luminance(color) < 0.2 ? 'dark' : 'light')]
          : []),
      ]);
    },
    onFullscreenChange: (handler) =>
      window.onResized(() => {
        void window.isFullscreen().then(handler);
      }),
    quit: () => window.close(),

    listBooks: () => call<BookSummary[]>('books_list'),
    addBook: (book) =>
      // Bytes travel as a plain array: a typed array would arrive as an object of numbered keys.
      call<Added>('book_add', {
        book: { ...book, cover: book.cover ? Array.from(book.cover) : null },
      }),
    loadBook: (id) => call<StoredBook | null>('book_load', { id }),
    bookCover: async (id) => {
      const cover = await call<ArrayBuffer>('book_cover', { id });
      return cover.ok ? { ok: true, value: new Uint8Array(cover.value) } : cover;
    },
    removeBook: (id) => call<null>('book_remove', { id }),
    restoreBook: (id) => call<null>('book_restore', { id }),
    markBookOpened: (id) => call<null>('book_opened', { id }),
    knownBookPaths: () => call<string[]>('books_known_paths'),

    finishPage: (page) => call<null>('page_finished', { page }),
    pagesTyped: (bookId) => call<PageTyped[]>('pages_typed', { bookId }),
    recentPages: (limit) => call<RecentPage[]>('pages_recent', { limit }),
    saveDraft: (draft) => call<null>('page_draft_save', { draft }),
    drafts: (bookId) => call<Draft[]>('page_drafts', { bookId }),
    clearDraft: (bookId, chapter, start, end) =>
      call<null>('page_draft_clear', { bookId, chapter, start, end }),
    setResume: (bookId, chapter, offset) =>
      call<null>('book_resume_set', { bookId, chapter, offset }),
    resetProgress: (bookId) => call<null>('book_progress_reset', { bookId }),
    setChapterSkipped: (bookId, chapter, skipped, progress) =>
      call<null>('chapter_skipped_set', { bookId, chapter, skipped, progress }),

    addTally: (tally) => call<null>('stats_tally_add', { tally }),
    weakSpots: () => call<WeakSpots>('stats_weak_spots', {}),
    addRun: (run) => call<null>('stats_run_add', { run }),
    history: () => call<Typed[]>('stats_history', {}),
    achievements: () => call<Earned[]>('achievements_list', {}),
    earn: (id) => call<boolean>('achievement_earn', { id }),
    resetStats: () => call<null>('stats_reset'),

    libraryFiles: () => call<LibraryFiles>('library_files'),
    backUp: async (suggestedName) => {
      const path = await save({
        defaultPath: suggestedName,
        filters: [{ name: 'Pagewright backup', extensions: ['backup'] }],
      });
      if (path === null) return { ok: true, value: null };
      return call<BackupSummary>('library_back_up', { path });
    },
    chooseBackup: async () => {
      const path = await open({
        filters: [{ name: 'Pagewright backup', extensions: ['backup', 'sqlite3'] }],
      });
      if (path === null) return { ok: true, value: null };
      const summary = await call<BackupSummary>('backup_inspect', { path });
      if (!summary.ok) return summary;
      const value: ChosenBackup = { path, name: nameOf(path), summary: summary.value };
      return { ok: true, value };
    },
    restoreBackup: (path) => call<Restored>('library_restore', { path }),
    undoRestore: () => call<Restored>('library_restore_undo'),

    chooseBookFiles: async () => {
      const chosen = await open({
        multiple: true,
        filters: [{ name: 'Books', extensions: [...bookExtensions] }],
      });
      return (chosen ?? []).map(fileAt);
    },
    canChooseFolders: true,
    chooseFolder: async () => (await open({ directory: true })) ?? undefined,
    booksInFolder: async (path) => {
      const inside = await callFiles<string[]>('folder_books', { path });
      return inside.ok ? { ok: true, value: inside.value.map(fileAt) } : inside;
    },
    chooseCover: async (bookId) => {
      const path = await open({
        filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'] }],
      });
      if (path === null) return { ok: true, value: false };
      const saved = await callFiles<null>('book_cover_from_file', { bookId, path });
      return saved.ok ? { ok: true, value: true } : saved;
    },
    canReveal: true,
    revealFile: (path) => callFiles<null>('file_reveal', { path }),

    readStarter: async (file) => {
      const read = await callFiles<ArrayBuffer>('starter_read', { name: file });
      return read.ok ? { ok: true, value: new Uint8Array(read.value) } : read;
    },
    fetchFromWeb: (url) => fetchBytes(url, info.version),
    cachedWebPage: (url, maxAgeMs) => call<string | null>('catalog_cached', { url, maxAgeMs }),
    cacheWebPage: (url, body) => call<null>('catalog_cache', { url, body }),
    openLink: (url) => callFiles<null>('link_open', { url }),
    checkForUpdate,
    installUpdate,
    // Best effort: if it's refused, the field is still there to paste into by hand.
    paste: () => invoke<undefined>('paste').catch(() => undefined),
    onFilesDropped: (handlers) =>
      getCurrentWebview().onDragDropEvent((event) => {
        const { payload } = event;
        if (payload.type === 'enter' || payload.type === 'over') handlers.hover(true);
        else if (payload.type === 'leave') handlers.hover(false);
        else {
          handlers.hover(false);
          void expand(payload.paths).then((files) => {
            handlers.drop(files);
          });
        }
      }),
    onFilesOpened: async (handler) => {
      const take = async () => {
        const paths = await invoke<string[]>('opened_files_take');
        if (paths.length) handler(paths.map(fileAt));
      };
      const unlisten = await listen('files-opened', () => void take());
      await take();
      return unlisten;
    },
  };
}
