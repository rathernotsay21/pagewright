import { matches, type MatchOptions } from './match';
import { breakChar, type PageChar } from './page';

export type ErrorMode = 'free' | 'fix-words' | 'stop';
export type BreakKey = 'return' | 'space';

export interface EngineOptions extends MatchOptions {
  readonly errorMode: ErrorMode;
  readonly breakKey: BreakKey;
  /** After this long without input the clock pauses; the time beyond it doesn't count. */
  readonly idleMs: number;
}

export type CharState = 'pending' | 'correct' | 'wrong' | 'corrected' | 'skipped';

export type InputResult =
  | { readonly kind: 'typed'; readonly changed: readonly number[]; readonly finished: boolean }
  /** Fix-words mode refuses Space while the current word has a mistake. */
  | { readonly kind: 'refused'; readonly word: number }
  | { readonly kind: 'ignored' };

export interface KeyTotals {
  attempts: number;
  misses: number;
  /** Time from the previous keystroke, summed over attempts that had one under `timingLimitMs`. */
  timedMs: number;
  timedAttempts: number;
}

export interface Numbers {
  readonly wpm: number;
  readonly rawWpm: number;
  /** 0 to 1. Fixed mistakes still count against it. */
  readonly accuracy: number;
  readonly activeMs: number;
  readonly correctChars: number;
  readonly keystrokes: number;
  readonly mistakes: number;
}

/** Gaps longer than this are thinking, not typing, so they don't count toward key timing. */
export const timingLimitMs = 2000;

/**
 * One attempt at typing one page. Holds the text state (what each character looks like) apart
 * from the keystroke counts and timings that the numbers come from.
 */
export class TypingSession {
  readonly chars: readonly PageChar[];
  readonly states: CharState[];
  /** What was typed where it didn't match, to show in place of the book's letter. */
  readonly typedAs: (string | undefined)[];
  readonly keys = new Map<string, KeyTotals>();
  readonly pairs = new Map<string, KeyTotals>();
  readonly missedWords = new Set<number>();

  #options: EngineOptions;
  #cursor = 0;
  /** Delete can't go back past here (fix-words mode locks finished words). */
  #floor = 0;
  #everMissed: boolean[];
  #keystrokes = 0;
  #correctKeystrokes = 0;
  #startedAt: number | undefined;
  #lastInputAt = 0;
  #lastKeystrokeAt: number | undefined;
  #activeMs = 0;
  #held = false;

  constructor(chars: readonly PageChar[], options: EngineOptions) {
    this.chars = chars;
    this.#options = options;
    this.states = chars.map(() => 'pending');
    this.typedAs = chars.map(() => undefined);
    this.#everMissed = chars.map(() => false);
    this.#skipForward([]);
  }

  get cursor(): number {
    return this.#cursor;
  }

  get finished(): boolean {
    return this.#cursor >= this.chars.length;
  }

  get started(): boolean {
    return this.#startedAt !== undefined;
  }

  /** Feeds committed text: one key, or several characters from an input method. */
  type(text: string, now: number): InputResult {
    if (this.finished) return { kind: 'ignored' };
    const changed: number[] = [];
    for (const typed of text.normalize('NFC')) {
      if (this.#cursor >= this.chars.length) break;
      const refused = this.#typeOne(typed, now, changed);
      if (refused !== undefined) return changed.length ? this.#typed(changed) : refused;
    }
    return this.#typed(changed);
  }

  /** Delete: removes one character. */
  deleteChar(now: number): InputResult {
    const target = this.#previousTypable(this.#cursor);
    if (this.#options.errorMode === 'stop' && this.states[this.#cursor] === 'wrong') {
      return this.#clearFrom(this.#cursor, now);
    }
    if (target === undefined) return { kind: 'ignored' };
    return this.#clearFrom(target, now);
  }

  /** Option-Delete on a Mac, Ctrl+Backspace on Linux: back to the start of the word. */
  deleteWord(now: number): InputResult {
    let target = this.#previousTypable(this.#cursor);
    if (target === undefined) return { kind: 'ignored' };
    // From just after a space, take the space and the word before it.
    while (target > this.#floor && this.chars[target]?.word === -1) {
      const before = this.#previousTypable(target);
      if (before === undefined) break;
      target = before;
    }
    while (target > this.#floor) {
      const before = this.#previousTypable(target);
      if (before === undefined || this.chars[before]?.word === -1) break;
      target = before;
    }
    return this.#clearFrom(target, now);
  }

  /** Stops the clock now (the pause card) until the next keystroke. */
  hold(now: number) {
    if (this.#startedAt === undefined || this.finished || this.#held) return;
    this.#activeMs += Math.min(now - this.#lastInputAt, this.#options.idleMs);
    this.#held = true;
  }

  get held(): boolean {
    return this.#held;
  }

  activeMs(now: number): number {
    if (this.#startedAt === undefined || this.finished || this.#held) return this.#activeMs;
    return this.#activeMs + Math.min(now - this.#lastInputAt, this.#options.idleMs);
  }

  /** True once the idle limit has passed since the last input. */
  paused(now: number): boolean {
    if (!this.started || this.finished) return false;
    return this.#held || now - this.#lastInputAt >= this.#options.idleMs;
  }

  numbers(now: number): Numbers {
    const activeMs = this.activeMs(now);
    const minutes = activeMs / 60_000;
    const correctChars = this.states.filter((s) => s === 'correct' || s === 'corrected').length;
    return {
      wpm: minutes > 0 ? correctChars / 5 / minutes : 0,
      rawWpm: minutes > 0 ? this.#keystrokes / 5 / minutes : 0,
      accuracy: this.#keystrokes > 0 ? this.#correctKeystrokes / this.#keystrokes : 1,
      activeMs,
      correctChars,
      keystrokes: this.#keystrokes,
      mistakes: this.#keystrokes - this.#correctKeystrokes,
    };
  }

  #typed(changed: number[]): InputResult {
    return { kind: 'typed', changed, finished: this.finished };
  }

  #typeOne(typed: string, now: number, changed: number[]): InputResult | undefined {
    const index = this.#cursor;
    const expected = this.chars[index];
    if (expected === undefined) return { kind: 'ignored' };

    const isBreakKey = typed === (this.#options.breakKey === 'return' ? breakChar : ' ');
    const right =
      expected.kind === 'break'
        ? isBreakKey
        : typed !== breakChar && this.#matches(expected.char, typed);

    if (
      right &&
      expected.kind !== 'letter' &&
      this.#options.errorMode === 'fix-words' &&
      this.#wordHasMistake(index)
    ) {
      return { kind: 'refused', word: this.chars[this.#wordStart(index)]?.word ?? -1 };
    }

    this.#tick(now);
    this.#count(index, right, now);

    if (!right && this.#options.errorMode === 'stop') {
      this.states[index] = 'wrong';
      this.typedAs[index] = typed;
      changed.push(index);
      return undefined;
    }

    if (right) {
      const fixed = this.#everMissed[index] === true;
      this.states[index] = fixed ? 'corrected' : 'correct';
      this.typedAs[index] = undefined;
    } else {
      this.states[index] = 'wrong';
      this.typedAs[index] = typed;
    }
    changed.push(index);
    this.#cursor = index + 1;
    if (right && expected.kind !== 'letter' && this.#options.errorMode === 'fix-words') {
      this.#floor = this.#cursor;
    }
    this.#skipForward(changed);
    if (this.finished) this.#finish(now);
    return undefined;
  }

  #matches(expected: string, typed: string): boolean {
    return matches(expected, typed, this.#options);
  }

  #count(index: number, right: boolean, now: number) {
    this.#keystrokes += 1;
    if (right) this.#correctKeystrokes += 1;
    else {
      this.#everMissed[index] = true;
      const word = this.chars[index]?.word ?? -1;
      if (word >= 0) this.missedWords.add(word);
    }

    const gap = this.#lastKeystrokeAt === undefined ? undefined : now - this.#lastKeystrokeAt;
    this.#lastKeystrokeAt = now;
    const timed = gap !== undefined && gap <= timingLimitMs ? gap : undefined;
    const key = keyName(this.chars[index]?.char ?? '');
    record(this.keys, key, right, timed);
    const previous = this.chars[index - 1];
    if (previous && previous.kind !== 'skip') {
      record(this.pairs, keyName(previous.char) + key, right, timed);
    }
  }

  #tick(now: number) {
    if (this.#startedAt === undefined) {
      this.#startedAt = now;
    } else if (this.#held) {
      // Time spent on the pause card doesn't count; the clock resumes with this key.
      this.#held = false;
    } else {
      this.#activeMs += Math.min(now - this.#lastInputAt, this.#options.idleMs);
    }
    this.#lastInputAt = now;
  }

  #finish(now: number) {
    // The clock already includes this last keystroke; freeze it here.
    this.#lastInputAt = now;
  }

  #skipForward(changed: number[]) {
    while (this.chars[this.#cursor]?.kind === 'skip') {
      this.states[this.#cursor] = 'skipped';
      changed.push(this.#cursor);
      this.#cursor += 1;
    }
  }

  #previousTypable(from: number): number | undefined {
    for (let i = from - 1; i >= this.#floor; i--) {
      if (this.chars[i]?.kind !== 'skip') return i;
    }
    return undefined;
  }

  #clearFrom(target: number, now: number): InputResult {
    this.#tick(now);
    const changed: number[] = [];
    for (let i = target; i <= Math.min(this.#cursor, this.chars.length - 1); i++) {
      if (this.chars[i]?.kind === 'skip') continue;
      if (this.states[i] !== 'pending') changed.push(i);
      this.states[i] = 'pending';
      this.typedAs[i] = undefined;
    }
    this.#cursor = target;
    return this.#typed(changed);
  }

  #wordStart(index: number): number {
    let start = index;
    while (start > this.#floor && (this.chars[start - 1]?.word ?? -1) !== -1) start -= 1;
    return start;
  }

  #wordHasMistake(index: number): boolean {
    for (let i = this.#wordStart(index); i < index; i++) {
      if (this.states[i] === 'wrong') return true;
    }
    return false;
  }
}

/** Key statistics group by lowercase letter; a space or break is named for its key. */
function keyName(char: string): string {
  if (char === ' ') return 'space';
  if (char === breakChar) return 'return';
  return char.toLocaleLowerCase();
}

function record(
  totals: Map<string, KeyTotals>,
  key: string,
  right: boolean,
  timed: number | undefined,
) {
  const entry = totals.get(key) ?? { attempts: 0, misses: 0, timedMs: 0, timedAttempts: 0 };
  entry.attempts += 1;
  if (!right) entry.misses += 1;
  if (timed !== undefined) {
    entry.timedMs += timed;
    entry.timedAttempts += 1;
  }
  totals.set(key, entry);
}
