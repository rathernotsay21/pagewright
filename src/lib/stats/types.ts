import type { KeyTotals } from '../engine/session';

/** One finished page, test or drill (src-tauri/src/stats.rs Typed). */
export interface Typed {
  readonly kind: 'page' | 'test' | 'drill';
  readonly bookId: number | null;
  /** For a page, its chapter; for a test or drill, its length in seconds. */
  readonly detail: number;
  readonly finishedAt: number;
  readonly activeMs: number;
  readonly characters: number;
  readonly correct: number;
  readonly wpm: number;
  readonly accuracy: number;
}

/** What a finished page, test or drill adds to the weak-spot totals. */
export interface Tally {
  readonly keys: readonly (readonly [string, KeyTotals])[];
  readonly pairs: readonly (readonly [string, KeyTotals])[];
  readonly missedWords: readonly string[];
}

export interface WeakSpots {
  readonly keys: readonly (readonly [string, KeyTotals])[];
  readonly pairs: readonly (readonly [string, KeyTotals])[];
  /** The most-missed words, most first. */
  readonly words: readonly { readonly word: string; readonly misses: number }[];
}

export interface RunFinished {
  readonly kind: 'test' | 'drill';
  readonly seconds: number;
  readonly bookId: number | null;
  readonly activeMs: number;
  readonly characters: number;
  readonly correct: number;
  readonly keystrokes: number;
  readonly mistakes: number;
  readonly wpm: number;
  readonly rawWpm: number;
  readonly accuracy: number;
}

export interface Earned {
  readonly id: string;
  readonly earnedAt: number;
}
