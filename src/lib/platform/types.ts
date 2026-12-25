import type { Command } from '../app/commands';
import type {
  Added,
  BookSummary,
  Draft,
  DraftSaved,
  NewBook,
  PageFinished,
  PageTyped,
  RecentPage,
  StoredBook,
} from '../library/types';
import type { Earned, RunFinished, Tally, Typed, WeakSpots } from '../stats/types';

export type OS = 'macos' | 'linux' | 'windows';

export type StorageError =
  | { readonly kind: 'unavailable'; readonly message: string }
  /** The library file can't be read. Restoring a backup sets it aside and starts afresh. */
  | { readonly kind: 'damaged'; readonly message: string }
  | { readonly kind: 'failed'; readonly message: string };

export type Outcome<T, E = StorageError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/** Why a book file couldn't be read (src-tauri/src/files.rs). */
export interface FileProblem {
  readonly kind: 'missing' | 'denied' | 'too-large' | 'not-a-book' | 'not-an-image' | 'failed';
  readonly message: string;
}

/** A book file the person chose, dropped or opened; read only when it is imported. */
export interface BookFile {
  readonly name: string;
  /** Where it lives on disk, when the platform knows (not for browser uploads). */
  readonly path: string | undefined;
  /** What the shelf already knows better than the file (a free classic's proper title). */
  readonly about?: BookAbout;
  read(): Promise<Outcome<Uint8Array, FileProblem>>;
}

/** A book's title, author and home page, when they come from somewhere other than the file. */
export interface BookAbout {
  readonly title?: string;
  readonly author?: string;
  /** The person typed this title or author: the same text under another name is another book. */
  readonly named?: boolean;
  readonly sourceUrl?: string;
  /** Leave out the file's own cover (a placeholder), so the book gets a generated one. */
  readonly plainCover?: boolean;
}

/** Why something couldn't be fetched from the web. */
export interface WebProblem {
  /** offline: no connection; missing: 404; refused: any other error status. */
  readonly kind: 'offline' | 'missing' | 'refused' | 'failed';
  readonly message: string;
}

export interface DropHandlers {
  /** Files are being dragged over the window (true) or have left it (false). */
  hover(over: boolean): void;
  drop(files: BookFile[]): void;
}

/**
 * Everything the interface needs from the computer it runs on.
 * The Tauri implementation is the app; the in-memory one backs browser previews and screen tests.
 */
/** What a backup holds, for the confirmation before a restore and the note after a backup. */
export interface BackupSummary {
  readonly books: number;
  readonly pagesTyped: number;
  /** When the backup file was written, if the system says. */
  readonly madeAt: number | null;
}

/** What a restore did. */
export interface Restored {
  readonly summary: BackupSummary;
  /** The name a damaged library was given in the data folder; Undo can't bring that one back. */
  readonly damagedKept: string | null;
}

export interface ChosenBackup {
  readonly path: string;
  /** The file's name, to show before restoring. */
  readonly name: string;
  readonly summary: BackupSummary;
}

export interface LibraryFiles {
  /** The data file, for Show data folder; null where there is none (the browser preview). */
  readonly dataFile: string | null;
  /** Whether a restore kept the library it replaced, so it can be put back. */
  readonly keptLibrary: boolean;
}

/** A newer version found by the update check. */
export interface AvailableUpdate {
  readonly version: string;
  /** What changed: its CHANGELOG entry, as Markdown list lines. */
  readonly notes: string;
}

/** How far an update has got: downloading (total unknown until the server says), then installing. */
export type UpdateProgress =
  | { readonly kind: 'downloading'; readonly downloaded: number; readonly total: number | null }
  | { readonly kind: 'installing' };

export interface Platform {
  readonly os: OS;
  readonly version: string;
  /** True on macOS, where commands live in the system menu bar instead of a toolbar menu button. */
  readonly menuBar: boolean;
  /** True when the page must handle shortcuts itself; a real menu bar handles its own. */
  readonly pageShortcuts: boolean;
  /** False in the Snap Store's and the Microsoft Store's copies, which the store keeps up to date. */
  readonly updatesItself: boolean;
  loadSettings(): Promise<Outcome<Record<string, string>>>;
  saveSetting(key: string, value: string): Promise<Outcome<null>>;
  /** Commands chosen from the native menu. Returns a function that stops listening. */
  onMenuCommand(handler: (command: Command) => void): Promise<() => void>;
  toggleFullscreen(): Promise<void>;
  /**
   * Paints the window and webview behind the page in this color, so a resize that outruns the
   * page's redraw shows the page color instead of a dark band under the title bar.
   */
  setBackground(color: string): Promise<void>;
  onFullscreenChange(handler: (fullscreen: boolean) => void): Promise<() => void>;
  quit(): Promise<void>;

  listBooks(): Promise<Outcome<BookSummary[]>>;
  addBook(book: NewBook): Promise<Outcome<Added>>;
  loadBook(id: number): Promise<Outcome<StoredBook | null>>;
  /** Cover image bytes; empty when the book has none. */
  bookCover(id: number): Promise<Outcome<Uint8Array>>;
  removeBook(id: number): Promise<Outcome<null>>;
  restoreBook(id: number): Promise<Outcome<null>>;
  markBookOpened(id: number): Promise<Outcome<null>>;
  /** Files books came from, removed ones included, so folder scans add only new files. */
  knownBookPaths(): Promise<Outcome<string[]>>;

  /** Saves a finished page with its numbers, the book's new progress and where to resume. */
  finishPage(page: PageFinished): Promise<Outcome<null>>;
  /** Pages finished since the book's progress was last reset, oldest first. */
  pagesTyped(bookId: number): Promise<Outcome<PageTyped[]>>;
  /** The latest pages typed across the shelf, finished or not, newest first. */
  recentPages(limit: number): Promise<Outcome<RecentPage[]>>;
  /** Saves a page part-way typed (one per page range) and makes it the place to pick up. */
  saveDraft(draft: DraftSaved): Promise<Outcome<null>>;
  /** A book's pages part-way typed, newest first. */
  drafts(bookId: number): Promise<Outcome<Draft[]>>;
  clearDraft(bookId: number, chapter: number, start: number, end: number): Promise<Outcome<null>>;
  setResume(bookId: number, chapter: number, offset: number): Promise<Outcome<null>>;
  /** Starts a book over; its finished pages stay in the history for statistics. */
  resetProgress(bookId: number): Promise<Outcome<null>>;
  setChapterSkipped(
    bookId: number,
    chapter: number,
    skipped: boolean,
    progress: number,
  ): Promise<Outcome<null>>;

  /** Adds a finished page's, test's or drill's keys, letter pairs and missed words. */
  addTally(tally: Tally): Promise<Outcome<null>>;
  weakSpots(): Promise<Outcome<WeakSpots>>;
  addRun(run: RunFinished): Promise<Outcome<null>>;
  /** Every finished page, test and drill, oldest first. */
  history(): Promise<Outcome<Typed[]>>;
  achievements(): Promise<Outcome<Earned[]>>;
  /** Records an achievement; true only the first time, so it is announced once. */
  earn(id: string): Promise<Outcome<boolean>>;
  /** Starts statistics over. Books keep their progress. */
  resetStats(): Promise<Outcome<null>>;

  libraryFiles(): Promise<Outcome<LibraryFiles>>;
  /** Asks where to save, then writes the whole library there; null when the person cancels. */
  backUp(suggestedName: string): Promise<Outcome<BackupSummary | null>>;
  /** Asks for a backup file and checks it can be restored; null when the person cancels. */
  chooseBackup(): Promise<Outcome<ChosenBackup | null>>;
  /** Replaces the library with a backup, keeping the current one so this can be undone. */
  restoreBackup(path: string): Promise<Outcome<Restored>>;
  /** Puts back the library the last restore replaced. */
  undoRestore(): Promise<Outcome<Restored>>;

  /** The system's open dialog, for the books Pagewright reads. */
  chooseBookFiles(): Promise<BookFile[]>;
  /** False where there is no folder dialog (the browser preview). */
  readonly canChooseFolders: boolean;
  /** The system's folder dialog; undefined when cancelled or unavailable. */
  chooseFolder(): Promise<string | undefined>;
  booksInFolder(path: string): Promise<Outcome<BookFile[], FileProblem>>;
  /** Pastes the clipboard into the field in use, as the system's own Paste does. */
  paste(): Promise<void>;
  onFilesDropped(handlers: DropHandlers): Promise<() => void>;
  /** Files opened with Pagewright from the file manager, File Explorer or Finder, including any from launch. */
  onFilesOpened(handler: (files: BookFile[]) => void): Promise<() => void>;

  /** Asks for a picture and makes it the book's cover; false when the person cancels. */
  chooseCover(bookId: number): Promise<Outcome<boolean, FileProblem>>;
  /** False where the file manager can't be reached (the browser preview). */
  readonly canReveal: boolean;
  /** Shows a book's file selected in the file manager, File Explorer or Finder. */
  revealFile(path: string): Promise<Outcome<null, FileProblem>>;

  /** A free classic bundled with the app (src-tauri/classics), by file name. */
  readStarter(file: string): Promise<Outcome<Uint8Array, FileProblem>>;
  /**
   * Fetches from a free library's website, saying who is asking. Only Project Gutenberg is
   * allowed (src-tauri/capabilities/default.json).
   */
  fetchFromWeb(url: string): Promise<Outcome<Uint8Array, WebProblem>>;
  /** A response saved by `cacheWebPage`, if it is younger than `maxAgeMs`. */
  cachedWebPage(url: string, maxAgeMs: number): Promise<Outcome<string | null>>;
  cacheWebPage(url: string, body: string): Promise<Outcome<null>>;
  /** Opens a web page in the person's browser; only the free libraries' sites are allowed. */
  openLink(url: string): Promise<Outcome<null, FileProblem>>;

  /** Asks GitHub whether a newer version is out (latest.json in the newest release). */
  checkForUpdate(): Promise<Outcome<AvailableUpdate | null, WebProblem>>;
  /**
   * Downloads the version the last check found, checks its signature, installs it and restarts
   * into it. Returns only if that fails.
   */
  installUpdate(onprogress: (progress: UpdateProgress) => void): Promise<Outcome<null, WebProblem>>;
}
