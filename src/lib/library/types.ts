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
  /** Chapters and characters to type, skipped chapters left out. */
  readonly chapters: number;
  readonly characters: number;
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
  readonly addedAt: number;
  readonly chapters: readonly NewChapter[];
}
