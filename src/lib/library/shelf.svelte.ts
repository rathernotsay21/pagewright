import { SvelteMap } from 'svelte/reactivity';
import type { BookFile, Platform } from '../platform/types';
import { addFile, type AddOutcome, type Reader } from './add';
import { imageType } from './covers';
import { decoded, pause } from './decoded';
import type { BookSummary, Draft, PageTyped, StoredBook } from './types';

export interface ImportProgress {
  readonly total: number;
  readonly done: number;
  /** The file being read now. */
  readonly current: string | undefined;
}

export interface Removed {
  readonly id: number;
  readonly title: string;
}

/** A book with its progress: finished pages and pages part-way typed. */
export interface Loaded {
  readonly book: StoredBook;
  readonly typed: PageTyped[];
  readonly drafts: Draft[];
}

/** How long Undo stays on screen after a book is removed. */
export const undoMs = 8000;

/** Longest the shelf waits for its covers before it first shows, in ms. */
const firstShowWait = 600;

/**
 * About as many books as a big window shows before scrolling. Their covers are read first and
 * their cards drawn first, so a library of hundreds shows as quickly as a small one.
 */
export const firstScreen = 48;

/** How many covers past the first screen are read at once, behind it. */
const coversTogether = 4;

/** Said when the library file can't be read, since restoring a backup is the way out. */
export const damagedLibrary =
  'Your library file is damaged, so nothing will be saved for now. To replace it with a backup, open Settings › Your data › Restore. The damaged file will be kept.';

/** The library's books and everything that changes them: adding, removing, folder scans. */
export class Shelf {
  books: BookSummary[] = $state.raw([]);
  loaded = $state(false);
  /** Set when the books couldn't be listed or changed. */
  problem: string | undefined = $state();
  progress: ImportProgress | undefined = $state.raw();
  /** Outcomes of the imports since the panel was last dismissed. */
  outcomes: AddOutcome[] = $state.raw([]);
  removed: Removed | undefined = $state.raw();
  /** Object URLs of cover images, by book id. */
  readonly covers = new SvelteMap<number, string>();
  /** Covers being read now, so a refresh meanwhile doesn't read them twice. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping; nothing shows it
  readonly #reading = new Set<number>();

  readonly #platform: Platform;
  readonly #read: Reader;
  #chain: Promise<unknown> = Promise.resolve();
  #undoTimer: ReturnType<typeof setTimeout> | undefined;

  /** Whether books' files can be shown in the file manager. */
  get canReveal(): boolean {
    return this.#platform.canReveal;
  }

  constructor(platform: Platform, read: Reader) {
    this.#platform = platform;
    this.#read = read;
  }

  async refresh(): Promise<void> {
    const listed = await this.#platform.listBooks();
    if (!listed.ok) {
      this.problem =
        listed.error.kind === 'damaged'
          ? damagedLibrary
          : `Pagewright couldn’t list your books: ${listed.error.message}`;
      return;
    }
    this.books = listed.value;
    const missing = listed.value.filter(
      (book) => book.hasCover && !this.covers.has(book.id) && !this.#reading.has(book.id),
    );
    // The first screen's covers come at once; the rest follow behind, a few at a time.
    const first = this.#readCovers(missing.slice(0, firstScreen), firstScreen);
    void first.then(() => this.#readCovers(missing.slice(firstScreen), coversTogether));
    // The first time, hold the shelf back a moment so it shows with its covers in place
    // rather than filling them in one by one. A slow disk only holds it so long.
    if (!this.loaded) await Promise.race([first, pause(firstShowWait)]);
    this.loaded = true;
    await first;
  }

  /** Reads the books' covers, `together` at a time. */
  async #readCovers(books: readonly BookSummary[], together: number): Promise<void> {
    for (const book of books) this.#reading.add(book.id);
    const queue = [...books];
    const reader = async () => {
      for (let book = queue.shift(); book; book = queue.shift()) {
        try {
          await this.#loadCover(book.id);
        } finally {
          this.#reading.delete(book.id);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(together, queue.length) }, reader));
  }

  async #loadCover(id: number): Promise<void> {
    const cover = await this.#platform.bookCover(id);
    if (!cover.ok || cover.value.length === 0) return;
    const blob = new Blob([cover.value as Uint8Array<ArrayBuffer>], {
      type: imageType(cover.value),
    });
    const url = URL.createObjectURL(blob);
    await decoded(url);
    this.covers.set(id, url);
  }

  /**
   * Adds files one at a time, in order; files added while a batch runs join the queue. A quiet
   * add (the first launch's welcome book) shows no progress or outcome panel.
   */
  add(files: readonly BookFile[], { quiet = false } = {}): Promise<AddOutcome[]> {
    if (files.length === 0) return Promise.resolve([]);
    if (quiet) {
      const batch = this.#chain.then(() => this.#addAll(files, true));
      this.#chain = batch;
      return batch;
    }
    const progress = this.progress;
    this.progress = progress
      ? { ...progress, total: progress.total + files.length }
      : { total: files.length, done: 0, current: undefined };
    const batch = this.#chain.then(() => this.#addAll(files));
    this.#chain = batch;
    return batch;
  }

  async #addAll(files: readonly BookFile[], quiet = false): Promise<AddOutcome[]> {
    const outcomes: AddOutcome[] = [];
    for (const file of files) {
      if (!quiet) this.#step({ current: file.name });
      const outcome = await addFile(this.#platform, this.#read, file).catch(
        (error: unknown): AddOutcome => ({
          kind: 'problem',
          name: file.name,
          path: file.path,
          reason: `“${file.name}” couldn’t be added: ${error instanceof Error ? error.message : String(error)}`,
        }),
      );
      outcomes.push(outcome);
      if (!quiet) this.outcomes = [...this.outcomes, outcome];
      if (outcome.kind !== 'problem') await this.refresh();
      if (!quiet) this.#step({ done: (this.progress?.done ?? 0) + 1, current: undefined });
    }
    if (!quiet && this.progress && this.progress.done >= this.progress.total)
      this.progress = undefined;
    return outcomes;
  }

  #step(change: Partial<ImportProgress>) {
    if (this.progress) this.progress = { ...this.progress, ...change };
  }

  dismissOutcomes() {
    this.outcomes = [];
  }

  /**
   * Adds the files in library folders that aren't on the shelf yet. Removed books stay removed,
   * and files in `refused` (ones that couldn't be added before) are left alone.
   */
  async scanFolders(
    folders: readonly string[],
    refused: readonly string[] = [],
  ): Promise<AddOutcome[]> {
    if (folders.length === 0) return [];
    const known = await this.#platform.knownBookPaths();
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local lookup, not state.
    const seen = new Set([...(known.ok ? known.value : []), ...refused]);
    const found: BookFile[] = [];
    const missing: string[] = [];
    for (const folder of folders) {
      const listed = await this.#platform.booksInFolder(folder);
      if (listed.ok)
        found.push(
          ...listed.value.filter((file) => file.path === undefined || !seen.has(file.path)),
        );
      else missing.push(folder);
    }
    if (missing.length > 0) {
      this.problem = `Pagewright couldn’t open ${missing.length === 1 ? 'the library folder' : 'these library folders'} ${missing.join(', ')}.`;
    }
    return this.add(found);
  }

  async remove(book: Pick<BookSummary, 'id' | 'title'>): Promise<void> {
    const done = await this.#platform.removeBook(book.id);
    if (!done.ok) {
      this.problem = `Pagewright couldn’t remove “${book.title}”: ${done.error.message}`;
      return;
    }
    this.books = this.books.filter((other) => other.id !== book.id);
    this.removed = { id: book.id, title: book.title };
    clearTimeout(this.#undoTimer);
    this.#undoTimer = setTimeout(() => {
      this.removed = undefined;
    }, undoMs);
  }

  async undo(): Promise<void> {
    const removed = this.removed;
    if (!removed) return;
    clearTimeout(this.#undoTimer);
    this.removed = undefined;
    const done = await this.#platform.restoreBook(removed.id);
    if (!done.ok)
      this.problem = `Pagewright couldn’t put “${removed.title}” back: ${done.error.message}`;
    await this.refresh();
  }

  dismissUndo() {
    clearTimeout(this.#undoTimer);
    this.removed = undefined;
  }

  /** Asks for a picture and makes it the book's cover. */
  async changeCover(book: Pick<BookSummary, 'id' | 'title'>): Promise<void> {
    const changed = await this.#platform.chooseCover(book.id);
    if (!changed.ok) {
      this.problem = `Pagewright couldn’t change the cover of “${book.title}”. ${changed.error.message}`;
      return;
    }
    if (!changed.value) return;
    this.problem = undefined;
    const old = this.covers.get(book.id);
    await this.#loadCover(book.id);
    if (old) URL.revokeObjectURL(old);
    await this.refresh();
  }

  /** Shows the file a book came from in the file manager. */
  async reveal(book: Pick<BookSummary, 'title' | 'sourcePath'>): Promise<void> {
    if (book.sourcePath === null) return;
    const shown = await this.#platform.revealFile(book.sourcePath);
    if (!shown.ok)
      this.problem = `Pagewright couldn’t show the file for “${book.title}”. ${shown.error.message}`;
  }

  /** Loads a book and its typed pages without changing the shelf's order. */
  async load(id: number): Promise<Loaded | undefined> {
    const [loaded, typed, drafts] = await Promise.all([
      this.#platform.loadBook(id),
      this.#platform.pagesTyped(id),
      this.#platform.drafts(id),
    ]);
    if (!loaded.ok || !loaded.value) {
      this.problem = loaded.ok
        ? 'That book is no longer on the shelf.'
        : `Pagewright couldn’t open the book: ${loaded.error.message}`;
      return undefined;
    }
    if (!typed.ok) this.problem = `Pagewright couldn’t read your progress: ${typed.error.message}`;
    return {
      book: loaded.value,
      typed: typed.ok ? typed.value : [],
      drafts: drafts.ok ? drafts.value : [],
    };
  }

  /** Loads a book and moves it to the front of the shelf. */
  async open(id: number): Promise<Loaded | undefined> {
    const loaded = await this.load(id);
    if (!loaded) return undefined;
    await this.#platform.markBookOpened(id);
    void this.refresh();
    return loaded;
  }
}
