import type { Command } from '../app/commands';
import type { Added, BookSummary, NewBook, StoredBook } from '../library/types';

export type OS = 'macos' | 'linux';

export type StorageError =
  | { readonly kind: 'unavailable'; readonly message: string }
  | { readonly kind: 'failed'; readonly message: string };

export type Outcome<T, E = StorageError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/** Why a book file couldn't be read (src-tauri/src/files.rs). */
export interface FileProblem {
  readonly kind: 'missing' | 'denied' | 'too-large' | 'not-a-book' | 'failed';
  readonly message: string;
}

/** A book file the person chose, dropped or opened; read only when it is imported. */
export interface BookFile {
  readonly name: string;
  /** Where it lives on disk, when the platform knows (not for browser uploads). */
  readonly path: string | undefined;
  read(): Promise<Outcome<Uint8Array, FileProblem>>;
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
export interface Platform {
  readonly os: OS;
  readonly version: string;
  /** True on macOS, where commands live in the system menu bar instead of a toolbar menu button. */
  readonly menuBar: boolean;
  /** True when the page must handle shortcuts itself; a real menu bar handles its own. */
  readonly pageShortcuts: boolean;
  loadSettings(): Promise<Outcome<Record<string, string>>>;
  saveSetting(key: string, value: string): Promise<Outcome<null>>;
  /** Commands chosen from the native menu. Returns a function that stops listening. */
  onMenuCommand(handler: (command: Command) => void): Promise<() => void>;
  toggleFullscreen(): Promise<void>;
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

  /** The system's open dialog, for EPUB, PDF and TXT files. */
  chooseBookFiles(): Promise<BookFile[]>;
  /** False where there is no folder dialog (the browser preview). */
  readonly canChooseFolders: boolean;
  /** The system's folder dialog; undefined when cancelled or unavailable. */
  chooseFolder(): Promise<string | undefined>;
  booksInFolder(path: string): Promise<Outcome<BookFile[], FileProblem>>;
  onFilesDropped(handlers: DropHandlers): Promise<() => void>;
  /** Files opened with Pagewright from the file manager or Finder, including any from launch. */
  onFilesOpened(handler: (files: BookFile[]) => void): Promise<() => void>;
}
