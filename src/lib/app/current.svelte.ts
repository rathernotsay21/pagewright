import type { Numbers, SessionSnapshot } from '../engine/session';
import type { PageLength } from '../import/paginate';
import { bookProgress, nextUntyped, pagesDone, typedSpans } from '../library/progress';
import { readingPages, samePlace } from '../library/reading';
import type { Loaded } from '../library/shelf.svelte';
import type { Draft, DraftSaved, PageTyped, StoredBook } from '../library/types';
import type { Platform } from '../platform/types';
import type { Tally } from '../stats/types';

interface Current {
  readonly book: StoredBook;
  /** Pages finished since the last reset. */
  readonly typed: readonly PageTyped[];
  readonly resume: { readonly chapter: number; readonly offset: number };
}

/** Where a page sits in its book. */
interface Range {
  readonly chapter: number;
  readonly start: number;
  readonly end: number;
}

const rangeKey = (range: Range) =>
  `${String(range.chapter)}:${String(range.start)}:${String(range.end)}`;

const rangeOf = (page: { chapterIndex: number; start: number; end: number }): Range => ({
  chapter: page.chapterIndex,
  start: page.start,
  end: page.end,
});

/**
 * The book last opened: shown on its page, typed, and offered in the Continue strip. It knows
 * the book's pages at the chosen length, what has been typed, and pages typed part-way. Its
 * saves go one at a time, in order.
 */
export class CurrentBook {
  readonly #platform: Platform;
  readonly #pageLength: () => PageLength;
  readonly #problem: (message: string) => void;
  #current: Current | undefined = $state.raw();
  /** The drafts as the book page last saw them. */
  drafts: readonly Draft[] = $state.raw([]);

  // Pages change with the book and the page length, not with every page typed.
  readonly #book = $derived(this.#current?.book);
  readonly pages = $derived(
    this.#book ? readingPages({ kind: 'book', book: this.#book }, this.#length()) : [],
  );
  readonly #spans = $derived(
    this.#current ? typedSpans(this.#current.book.chapters, this.#current.typed) : [],
  );
  /** Share of the book typed, 0 to 1. */
  readonly fraction = $derived(
    this.#current ? bookProgress(this.#current.book.chapters, this.#spans).fraction : 0,
  );
  /** The page holding the place to pick up from. */
  readonly resumePage = $derived(
    this.#current
      ? samePlace(this.pages, {
          chapterIndex: this.#current.resume.chapter,
          start: this.#current.resume.offset,
        })
      : 1,
  );
  /** The first page not typed yet, from the resume page on. */
  readonly continuePage = $derived(
    this.#current
      ? nextUntyped(
          pagesDone(this.#current.book.chapters, this.#spans, this.pages),
          this.resumePage,
        )
      : 1,
  );

  /**
   * Pages typed part-way, by range. Plain, not reactive: it changes with every keystroke, and
   * only a page's first showing and the book page read it.
   */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- deliberately not reactive, see above.
  #saved = new Map<string, Draft>();
  /** Saves go one at a time, in order; a draft waiting its turn is replaced by a newer one. */
  #writes: Promise<unknown> = Promise.resolve();
  #waitingDraft: DraftSaved | undefined;

  constructor(
    platform: Platform,
    pageLength: () => PageLength,
    problem: (message: string) => void,
  ) {
    this.#platform = platform;
    this.#pageLength = pageLength;
    this.#problem = problem;
  }

  /** The chosen page length; a method, so the pages above can read it before it is set. */
  #length(): PageLength {
    return this.#pageLength();
  }

  get book(): StoredBook | undefined {
    return this.#current?.book;
  }

  /** Pages finished since the last reset. */
  get typed(): readonly PageTyped[] {
    return this.#current?.typed ?? [];
  }

  /** Makes a loaded book the current one. */
  open(loaded: Loaded) {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- not reactive, see #saved.
    this.#saved = new Map(loaded.drafts.map((draft) => [rangeKey(draft), draft]));
    this.drafts = loaded.drafts;
    this.#current = {
      book: loaded.book,
      typed: loaded.typed,
      resume: { chapter: loaded.book.resumeChapter, offset: loaded.book.resumeOffset },
    };
  }

  /** Makes a book loaded at launch the current one, unless another was opened meanwhile. */
  adopt(loaded: Loaded | undefined) {
    if (loaded && !this.#current) this.open(loaded);
  }

  /** Remembers a page as the place to pick up from. */
  remember(page: number) {
    const at = this.pages[page - 1];
    if (!this.#current || !at) return;
    this.#current = { ...this.#current, resume: { chapter: at.chapterIndex, offset: at.start } };
    void this.#platform.setResume(this.#current.book.id, at.chapterIndex, at.start);
  }

  /** Shows the book page the drafts as they are now. */
  showDrafts() {
    this.drafts = [...this.#saved.values()];
  }

  /**
   * Saves a finished page; the next page becomes the place to pick up from. Resolves once it
   * is saved, with whether it finished its chapter, or undefined when there was no such page.
   */
  async finish(
    page: number,
    numbers: Numbers,
    characters: number,
    tally: Tally,
  ): Promise<{ chapterFinished: boolean } | undefined> {
    const done = this.pages[page - 1];
    if (!this.#current || !done) return undefined;
    const next = this.pages[page] ?? done;
    const typed: PageTyped[] = [
      ...this.#current.typed,
      {
        chapter: done.chapterIndex,
        start: done.start,
        end: done.end,
        finishedAt: Date.now(),
        activeMs: numbers.activeMs,
        wpm: numbers.wpm,
        accuracy: numbers.accuracy,
        mistakes: numbers.mistakes,
      },
    ];
    const { chapters } = this.#current.book;
    const spansAfter = typedSpans(chapters, typed);
    const progress = bookProgress(chapters, spansAfter).fraction;
    const chapterFinished = pagesDone(
      chapters,
      spansAfter,
      this.pages.filter((other) => other.chapterIndex === done.chapterIndex),
    ).every(Boolean);
    this.#current = {
      ...this.#current,
      typed,
      resume: { chapter: next.chapterIndex, offset: next.start },
    };
    this.#saved.delete(rangeKey(rangeOf(done)));
    const finished = {
      bookId: this.#current.book.id,
      ...rangeOf(done),
      activeMs: Math.round(numbers.activeMs),
      characters,
      correct: numbers.correctChars,
      keystrokes: numbers.keystrokes,
      mistakes: numbers.mistakes,
      wpm: numbers.wpm,
      rawWpm: numbers.rawWpm,
      accuracy: numbers.accuracy,
      progress,
      resumeChapter: next.chapterIndex,
      resumeOffset: next.start,
    };
    // After any save of this page still waiting, so the finished page clears its draft.
    const saving = this.#writes.then(() => this.#platform.finishPage(finished));
    this.#writes = saving;
    const saved = await saving;
    if (!saved.ok) this.#problem(`Pagewright couldn’t save that page: ${saved.error.message}`);
    await this.#platform.addTally(tally);
    return { chapterFinished };
  }

  /** Keeps a page part-way typed, so it reopens at the same letter. */
  saveDraft(page: number, snapshot: SessionSnapshot, numbers: Numbers) {
    const at = this.pages[page - 1];
    if (!this.#current || !at) return;
    const range = rangeOf(at);
    const state = JSON.stringify(snapshot);
    const typed = snapshot.cursor;
    this.#saved.set(rangeKey(range), { ...range, updatedAt: Date.now(), typed, state });
    const waiting = this.#waitingDraft !== undefined;
    this.#waitingDraft = {
      bookId: this.#current.book.id,
      ...range,
      typed,
      activeMs: Math.round(numbers.activeMs),
      wpm: numbers.wpm,
      accuracy: numbers.accuracy,
      state,
    };
    if (waiting) return;
    this.#writes = this.#writes.then(async () => {
      const next = this.#waitingDraft;
      this.#waitingDraft = undefined;
      if (!next) return;
      const saved = await this.#platform.saveDraft(next);
      if (!saved.ok) this.#problem(`Pagewright couldn’t save your typing: ${saved.error.message}`);
    });
  }

  /** The saved state of a page typed part-way, if there is one and it still reads. */
  draftOf(page: { chapterIndex: number; start: number; end: number }) {
    const draft = this.#saved.get(rangeKey(rangeOf(page)));
    if (!draft) return undefined;
    try {
      return JSON.parse(draft.state) as SessionSnapshot;
    } catch {
      return undefined;
    }
  }

  /** Forgets what was typed on a page, to start it over. */
  forgetDraft(page: { chapterIndex: number; start: number; end: number }) {
    if (!this.#current) return;
    const range = rangeOf(page);
    if (!this.#saved.delete(rangeKey(range))) return;
    const id = this.#current.book.id;
    this.#writes = this.#writes.then(() =>
      this.#platform.clearDraft(id, range.chapter, range.start, range.end),
    );
  }

  /** Skips a chapter, or includes it again; resolves once saved. */
  async skipChapter(chapter: number, skipped: boolean) {
    if (!this.#current) return;
    const chapters = this.#current.book.chapters.map((other, index) =>
      index === chapter ? { ...other, skipped } : other,
    );
    const progress = bookProgress(chapters, typedSpans(chapters, this.#current.typed)).fraction;
    this.#current = { ...this.#current, book: { ...this.#current.book, chapters } };
    const saved = await this.#platform.setChapterSkipped(
      this.#current.book.id,
      chapter,
      skipped,
      progress,
    );
    if (!saved.ok) this.#problem(`Pagewright couldn’t change that chapter: ${saved.error.message}`);
  }

  /** Forgets everything typed of a book; resolves once saved. */
  async reset(id: number) {
    if (this.#current?.book.id === id) {
      this.#current = { ...this.#current, typed: [], resume: { chapter: 0, offset: 0 } };
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- not reactive, see #saved.
      this.#saved = new Map();
      this.drafts = [];
    }
    const resetting = this.#writes.then(() => this.#platform.resetProgress(id));
    this.#writes = resetting;
    const saved = await resetting;
    if (!saved.ok) this.#problem(`Pagewright couldn’t reset the book: ${saved.error.message}`);
  }
}
