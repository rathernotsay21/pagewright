import { couldBecome, isHan, matches, sameLetter, sameScript, type MatchOptions } from './match';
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
  /** Space is refused while the current word has a mistake, except in free mode. */
  | { readonly kind: 'refused'; readonly word: number }
  | { readonly kind: 'ignored' };

/**
 * `partial`: on its way to the book's letter ("e" for "ệ"). `open`: a Chinese input method's
 * current guess at the characters, which the person hasn't chosen yet, so it isn't a mistake.
 */
export type CompositionMark = 'right' | 'partial' | 'open' | 'wrong';

/**
 * How text an input method is still composing would land on the page. `marks` has one entry per
 * composed character judged against the book; `rest` is what couldn't be judged yet (pinyin over
 * Chinese, kana over kanji), to show beside the caret until it's converted.
 */
export interface CompositionPreview {
  readonly marks: readonly {
    readonly index: number;
    readonly mark: CompositionMark;
  }[];
  /** Where the caret would be. */
  readonly end: number;
  readonly rest: string;
}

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

/**
 * A page part-way typed, as saved between visits: enough to put every letter, count and timing
 * back where it was. States are one letter per character (see `stateCodes`).
 */
export interface SessionSnapshot {
  readonly length: number;
  readonly cursor: number;
  readonly floor: number;
  readonly states: string;
  readonly typedAs: readonly (readonly [number, string])[];
  readonly everMissed: readonly number[];
  readonly missedWords: readonly number[];
  readonly keystrokes: number;
  readonly correctKeystrokes: number;
  readonly activeMs: number;
  readonly keys: readonly (readonly [string, KeyTotals])[];
  readonly pairs: readonly (readonly [string, KeyTotals])[];
}

const stateCodes: Record<CharState, string> = {
  pending: 'p',
  correct: 'c',
  wrong: 'w',
  corrected: 'f',
  skipped: 's',
};
const codeStates = new Map(
  Object.entries(stateCodes).map(([state, code]) => [code, state as CharState]),
);

/** Gaps longer than this are thinking, not typing, so they don't count toward key timing. */
export const timingLimitMs = 2000;

/**
 * UniKey, OpenKey and similar Vietnamese typing programs change a letter already typed ("a" to
 * "ă") by sending Backspace and the new letter themselves, faster than anyone's fingers.
 */
export const rewriteLimitMs = 40;

/** Blanks no key types. OpenKey sends one, and takes it back, before it changes a letter. */
const blank = /[\u200B-\u200D\u202F]/u;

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
  /** The last thing typed at each character, kept after Delete to recognize a rewrite. */
  readonly #attempts: ({ typed: string; right: boolean; firstMiss: boolean } | undefined)[] = [];
  #deletedAt = -Infinity;
  #rewrites = false;
  /** Blanks waiting to be taken back; they never reach the page. */
  #blanks = 0;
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

  /**
   * Feeds committed text: one key, or several characters from an input method. `keyTimes` gives,
   * per character, when it appeared while being composed, so key timings stay true for text an
   * input method commits a word at a time.
   */
  type(text: string, now: number, keyTimes: readonly (number | undefined)[] = []): InputResult {
    if (this.finished) return { kind: 'ignored' };
    const changed: number[] = [];
    let k = 0;
    for (const typed of text.normalize('NFC')) {
      if (this.#cursor >= this.chars.length) break;
      this.#blanks = blank.test(typed) ? this.#blanks + 1 : 0;
      if (this.#blanks) continue;
      const at = Math.min(keyTimes[k] ?? now, now);
      k += 1;
      const refused = this.#typeOne(typed, now, changed, at);
      if (refused !== undefined) return changed.length ? this.#typed(changed) : refused;
    }
    return this.#typed(changed);
  }

  /** Text being composed counts as typing for the clock, though nothing is judged until committed. */
  touch(now: number) {
    if (!this.finished) this.#tick(now);
  }

  /** Where text still being composed would land, judged without changing anything. */
  preview(text: string): CompositionPreview {
    const marks: { index: number; mark: CompositionMark }[] = [];
    const typed = Array.from(text.normalize('NFC'));
    let index = this.#cursor;
    let k = 0;
    for (; k < typed.length; k++) {
      while (this.chars[index]?.kind === 'skip') index += 1;
      const char = typed[k] ?? '';
      const expected = this.chars[index];
      if (expected === undefined) break;
      if (expected.kind === 'letter' && !sameScript(char, expected.char)) break;
      const mark =
        expected.kind === 'break'
          ? char === (this.#options.breakKey === 'return' ? breakChar : ' ')
            ? 'right'
            : 'wrong'
          : this.#matches(expected.char, char)
            ? 'right'
            : expected.kind === 'letter' && couldBecome(expected.char, char, this.#options)
              ? 'partial'
              : expected.kind === 'letter' && isHan(expected.char)
                ? 'open'
                : 'wrong';
      marks.push({ index, mark });
      if (mark === 'wrong' && this.#options.errorMode === 'stop') {
        k = typed.length;
        break;
      }
      index += 1;
    }
    while (this.chars[index]?.kind === 'skip') index += 1;
    return { marks, end: Math.min(index, this.chars.length), rest: typed.slice(k).join('') };
  }

  /** Delete: removes one character. */
  deleteChar(now: number): InputResult {
    if (this.#blanks) {
      this.#blanks -= 1;
      return this.#typed([]);
    }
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

  /**
   * Letters of the current word that a typing program such as UniKey may still turn into the
   * book's letter. Empty until one has been seen changing a letter.
   */
  unfinished(): number[] {
    const indexes: number[] = [];
    if (!this.#rewrites) return indexes;
    for (let i = this.#wordStart(this.#cursor); i < this.#cursor; i++) {
      const expected = this.chars[i];
      const typed = this.typedAs[i];
      if (expected && typed && couldBecome(expected.char, typed, this.#options)) indexes.push(i);
    }
    return indexes;
  }

  /** The page as typed so far, to save and later `restore`. */
  snapshot(now: number): SessionSnapshot {
    return {
      length: this.chars.length,
      cursor: this.#cursor,
      floor: this.#floor,
      states: this.states.map((state) => stateCodes[state]).join(''),
      typedAs: this.typedAs.flatMap((typed, index): [number, string][] =>
        typed === undefined ? [] : [[index, typed]],
      ),
      everMissed: this.#everMissed.flatMap((missed, index) => (missed ? [index] : [])),
      missedWords: [...this.missedWords],
      keystrokes: this.#keystrokes,
      correctKeystrokes: this.#correctKeystrokes,
      activeMs: this.activeMs(now),
      keys: [...this.keys].map(([key, totals]) => [key, { ...totals }]),
      pairs: [...this.pairs].map(([key, totals]) => [key, { ...totals }]),
    };
  }

  /**
   * Puts a saved page back. The clock stays stopped until the next keystroke, so time away
   * doesn't count. Returns false, changing nothing, if the snapshot is for different text.
   */
  restore(saved: SessionSnapshot): boolean {
    const states = saved.states.split('').map((code) => codeStates.get(code));
    if (
      saved.length !== this.chars.length ||
      states.length !== this.chars.length ||
      states.some((state) => state === undefined) ||
      saved.cursor < 0 ||
      saved.cursor > this.chars.length ||
      saved.keystrokes <= 0 ||
      // Skipped characters (punctuation, when skipped) must sit where they did.
      this.chars.some(
        (char, index) =>
          (states[index] === 'skipped') !== (char.kind === 'skip' && index < saved.cursor),
      )
    ) {
      return false;
    }
    states.forEach((state, index) => (this.states[index] = state ?? 'pending'));
    this.typedAs.fill(undefined);
    for (const [index, typed] of saved.typedAs) {
      if (index >= 0 && index < this.chars.length) this.typedAs[index] = typed;
    }
    this.#everMissed.fill(false);
    for (const index of saved.everMissed) this.#everMissed[index] = true;
    this.missedWords.clear();
    for (const word of saved.missedWords) this.missedWords.add(word);
    this.keys.clear();
    for (const [key, totals] of saved.keys) this.keys.set(key, { ...totals });
    this.pairs.clear();
    for (const [key, totals] of saved.pairs) this.pairs.set(key, { ...totals });
    this.#cursor = saved.cursor;
    this.#floor = Math.min(saved.floor, saved.cursor);
    this.#keystrokes = saved.keystrokes;
    this.#correctKeystrokes = saved.correctKeystrokes;
    this.#activeMs = saved.activeMs;
    this.#startedAt = 0;
    this.#lastKeystrokeAt = undefined;
    this.#held = true;
    return true;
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

  #typeOne(typed: string, now: number, changed: number[], keyAt: number): InputResult | undefined {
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
      this.#options.errorMode !== 'free' &&
      this.#wordHasMistake(index)
    ) {
      return { kind: 'refused', word: this.chars[this.#wordStart(index)]?.word ?? -1 };
    }

    this.#tick(now);
    const earlier = this.#attempts[index];
    if (earlier && now - this.#deletedAt <= rewriteLimitMs && sameLetter(earlier.typed, typed)) {
      if (earlier.typed !== typed) this.#rewrites = true;
      this.#recount(index, earlier, right);
      earlier.typed = typed;
    } else {
      const firstMiss = !right && this.#everMissed[index] !== true;
      this.#attempts[index] = { typed, right, firstMiss };
      this.#count(index, right, keyAt);
    }

    const unfinished =
      this.#rewrites &&
      expected.kind === 'letter' &&
      couldBecome(expected.char, typed, this.#options);
    if (!right && this.#options.errorMode === 'stop' && !unfinished) {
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
    const timed = gap !== undefined && gap >= 0 && gap <= timingLimitMs ? gap : undefined;
    const key = keyName(this.chars[index]?.char ?? '');
    record(this.keys, key, right, timed);
    const previous = this.chars[index - 1];
    if (previous && previous.kind !== 'skip') {
      record(this.pairs, keyName(previous.char) + key, right, timed);
    }
  }

  /** A typing program changed a letter: judge what it is now, as the one keystroke it was. */
  #recount(index: number, earlier: { right: boolean; firstMiss: boolean }, right: boolean) {
    if (earlier.right === right) return;
    const change = right ? 1 : -1;
    earlier.right = right;
    this.#correctKeystrokes += change;
    const word = this.chars[index]?.word ?? -1;
    if (!right) {
      earlier.firstMiss = this.#everMissed[index] !== true;
      this.#everMissed[index] = true;
      if (word >= 0) this.missedWords.add(word);
    } else if (earlier.firstMiss) {
      this.#everMissed[index] = false;
      if (!this.chars.some((char, i) => char.word === word && this.#everMissed[i])) {
        this.missedWords.delete(word);
      }
    }
    const key = keyName(this.chars[index]?.char ?? '');
    const before = this.chars[index - 1];
    for (const totals of [
      this.keys.get(key),
      before && before.kind !== 'skip' ? this.pairs.get(keyName(before.char) + key) : undefined,
    ]) {
      if (totals) totals.misses -= change;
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
    this.#deletedAt = now;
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
