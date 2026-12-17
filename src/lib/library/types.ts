import type { Format } from '../import/book';

/** A book on the shelf, as listed (src-tauri/src/books.rs BookSummary). */
export interface BookSummary {
  readonly id: number;
  readonly title: string;
  readonly author: string;
  readonly format: Format;
  readonly hasCover: boolean;
  readonly addedAt: number;
  readonly openedAt: number | null;
  /** The file it was imported from, when known. */
  readonly sourcePath: string | null;
  /** The web page of a book downloaded from a free library (Project Gutenberg's page for it). */
  readonly sourceUrl: string | null;
  /** Chapters and characters to type, skipped chapters left out. */
  readonly chapters: number;
  readonly characters: number;
  /** Share of the book typed, 0 to 1. */
  readonly progress: number;
}

export interface NewChapter {
  readonly title: string;
  readonly skipped: boolean;
  /** Paragraphs joined by a blank line: the text pages index into. */
  readonly text: string;
}

export interface NewBook {
  readonly hash: string;
  readonly title: string;
  readonly author: string;
  readonly language: string;
  readonly description: string;
  readonly format: Format;
  readonly sourceName: string;
  readonly sourcePath: string | null;
  readonly sourceUrl: string | null;
  readonly cover: Uint8Array | null;
  readonly coverType: string | null;
  readonly chapters: readonly NewChapter[];
}

export interface Added {
  readonly id: number;
  /** The same file was already on the shelf; that book is returned instead of a copy. */
  readonly existing: boolean;
}

export interface StoredBook {
  readonly id: number;
  readonly title: string;
  readonly author: string;
  readonly language: string;
  readonly description: string;
  readonly format: Format;
  readonly sourceName: string;
  readonly sourcePath: string | null;
  readonly sourceUrl: string | null;
  readonly addedAt: number;
  /** Where to pick up: a chapter and a character offset into its text. */
  readonly resumeChapter: number;
  readonly resumeOffset: number;
  readonly chapters: readonly NewChapter[];
}

/** A finished page, as stored (src-tauri/src/progress.rs). Offsets index into the chapter's text. */
export interface PageTyped {
  readonly chapter: number;
  readonly start: number;
  readonly end: number;
  readonly finishedAt: number;
  readonly activeMs: number;
  readonly wpm: number;
  readonly accuracy: number;
  readonly mistakes: number;
}

export interface PageFinished {
  readonly bookId: number;
  readonly chapter: number;
  readonly start: number;
  readonly end: number;
  readonly activeMs: number;
  readonly characters: number;
  readonly correct: number;
  readonly keystrokes: number;
  readonly mistakes: number;
  readonly wpm: number;
  readonly rawWpm: number;
  readonly accuracy: number;
  /** The book's share typed after this page, 0 to 1. */
  readonly progress: number;
  readonly resumeChapter: number;
  readonly resumeOffset: number;
}

export interface RecentPage {
  readonly bookId: number;
  readonly bookTitle: string;
  readonly chapterTitle: string;
  readonly chapter: number;
  readonly start: number;
  readonly finishedAt: number;
  readonly activeMs: number;
  readonly wpm: number;
  readonly accuracy: number;
  /** False for a page still being typed. */
  readonly finished: boolean;
}

/** A page part-way typed, saved after each keystroke (src-tauri/src/progress.rs DraftSaved). */
export interface DraftSaved {
  readonly bookId: number;
  readonly chapter: number;
  readonly start: number;
  readonly end: number;
  /** Characters typed so far. */
  readonly typed: number;
  readonly activeMs: number;
  readonly wpm: number;
  readonly accuracy: number;
  /** A JSON SessionSnapshot. */
  readonly state: string;
}

export interface Draft {
  readonly chapter: number;
  readonly start: number;
  readonly end: number;
  readonly updatedAt: number;
  readonly typed: number;
  readonly state: string;
}
