import { describe, expect, it } from 'vitest';
import { buildPage } from './page';
import { TypingSession, type EngineOptions } from './session';

const defaults: EngineOptions = {
  errorMode: 'free',
  breakKey: 'return',
  idleMs: 5000,
  ignoreAccents: false,
  ignoreCase: false,
};

function session(text: string | string[], options: Partial<EngineOptions> = {}) {
  const paragraphs = typeof text === 'string' ? [text] : text;
  return new TypingSession(buildPage({ paragraphs }, { skipPunctuation: false }), {
    ...defaults,
    ...options,
  });
}

/** Types each character 200 ms apart, starting at `start`. Returns the time after the last key. */
function typeAll(s: TypingSession, keys: string, start = 0): number {
  let now = start;
  for (const key of keys) {
    s.type(key, now);
    now += 200;
  }
  return now - 200;
}

const view = (s: TypingSession) => s.states.map((state) => state[0]).join('');

describe('free mode', () => {
  it('marks a wrong key and moves on', () => {
    const s = session('cat');
    typeAll(s, 'cot');
    expect(view(s)).toBe('cwc');
    expect(s.typedAs[1]).toBe('o');
    expect(s.finished).toBe(true);
  });

  it('marks a fixed letter as corrected', () => {
    const s = session('cat');
    s.type('c', 0);
    s.type('o', 100);
    s.deleteChar(200);
    expect(view(s)).toBe('cpp');
    s.type('a', 300);
    s.type('t', 400);
    expect(s.states).toEqual(['correct', 'corrected', 'correct']);
  });

  it('lets Delete cross words', () => {
    const s = session('a b');
    typeAll(s, 'a ');
    s.deleteChar(1000);
    s.deleteChar(1100);
    expect(s.cursor).toBe(0);
  });
});

describe('fix-words mode', () => {
  it('refuses Space while the word has a mistake', () => {
    const s = session('to be', { errorMode: 'fix-words' });
    typeAll(s, 'tx');
    expect(s.type(' ', 1000)).toEqual({ kind: 'refused', word: 0 });
    expect(s.cursor).toBe(2);
    s.deleteChar(1100);
    s.type('o', 1200);
    expect(s.type(' ', 1300).kind).toBe('typed');
    expect(s.cursor).toBe(3);
  });

  it('locks finished words', () => {
    const s = session('to be', { errorMode: 'fix-words' });
    typeAll(s, 'to b');
    s.deleteChar(2000);
    expect(s.deleteChar(2100)).toEqual({ kind: 'ignored' });
    expect(s.cursor).toBe(3);
  });

  it('doesn’t count a refused Space as a keystroke', () => {
    const s = session('to be', { errorMode: 'fix-words' });
    typeAll(s, 'tx');
    s.type(' ', 1000);
    expect(s.numbers(1000).keystrokes).toBe(2);
  });
});

describe('stop mode', () => {
  it('keeps the caret until the right key', () => {
    const s = session('ab', { errorMode: 'stop' });
    s.type('x', 0);
    s.type('y', 100);
    expect(s.cursor).toBe(0);
    expect(s.states[0]).toBe('wrong');
    expect(s.typedAs[0]).toBe('y');
    s.type('a', 200);
    expect(s.states[0]).toBe('corrected');
    expect(s.cursor).toBe(1);
    const numbers = s.numbers(200);
    expect(numbers.keystrokes).toBe(3);
    expect(numbers.mistakes).toBe(2);
  });

  it('clears a shown mistake with Delete', () => {
    const s = session('ab', { errorMode: 'stop' });
    s.type('x', 0);
    s.deleteChar(100);
    expect(s.states[0]).toBe('pending');
    expect(s.cursor).toBe(0);
  });
});

describe('breaks', () => {
  it('take Return by default', () => {
    const s = session(['a', 'b']);
    typeAll(s, 'a\nb');
    expect(view(s)).toBe('ccc');
  });

  it('take Space when the person prefers', () => {
    const s = session(['a', 'b'], { breakKey: 'space' });
    typeAll(s, 'a b');
    expect(view(s)).toBe('ccc');
  });

  it('don’t accept the other key', () => {
    const s = session(['a', 'b']);
    typeAll(s, 'a b');
    expect(view(s)).toBe('cwc');
  });

  it('Return is wrong where a letter is expected', () => {
    const s = session('ab');
    typeAll(s, '\n');
    expect(s.states[0]).toBe('wrong');
  });
});

describe('equivalences and leniency', () => {
  it('accepts the keyboard key for curly quotes and dashes', () => {
    const s = session('“Don’t—go”');
    typeAll(s, '"Don\'t-go"');
    expect(s.states.every((state) => state === 'correct')).toBe(true);
  });

  it('accepts unaccented letters only when asked', () => {
    const strict = session('café');
    typeAll(strict, 'cafe');
    expect(strict.states[3]).toBe('wrong');
    const lenient = session('café', { ignoreAccents: true });
    typeAll(lenient, 'cafe');
    expect(lenient.states[3]).toBe('correct');
  });

  it('ignores capitalization only when asked', () => {
    const s = session('Alice', { ignoreCase: true });
    typeAll(s, 'alice');
    expect(view(s)).toBe('ccccc');
  });
});

describe('composition and untypable characters', () => {
  it('takes several committed characters at once', () => {
    const s = session('Việt Nam');
    const result = s.type('Việt', 0);
    expect(result).toEqual({ kind: 'typed', changed: [0, 1, 2, 3], finished: false });
    expect(s.cursor).toBe(4);
  });

  it('accepts a decomposed letter from an input method', () => {
    const s = session('é');
    s.type('e\u0301', 0);
    expect(s.states[0]).toBe('correct');
  });

  it('skips characters a keyboard can’t type', () => {
    const s = session('a†b');
    const result = s.type('a', 0);
    expect(result).toEqual({ kind: 'typed', changed: [0, 1], finished: false });
    expect(s.states[1]).toBe('skipped');
    s.type('b', 100);
    expect(s.finished).toBe(true);
    s.deleteChar(200);
    expect(s.cursor).toBe(2);
    s.deleteChar(300);
    expect(s.cursor).toBe(0);
  });

  it('skips a leading untypable character', () => {
    expect(session('§1').cursor).toBe(1);
  });
});

describe('deleteWord', () => {
  it.each([
    ['in the middle of a word', 'one two', 'one tw', 4],
    ['just after a space', 'one two', 'one ', 0],
    ['at the end of a word', 'one two', 'one two', 4],
  ])('goes back to the start of the word %s', (_case, text, typed, cursor) => {
    const s = session(text);
    typeAll(s, typed);
    s.deleteWord(5000);
    expect(s.cursor).toBe(cursor);
    expect(s.states.slice(cursor).every((state) => state === 'pending')).toBe(true);
  });
});

describe('timing', () => {
  it('starts the clock at the first keystroke', () => {
    const s = session('abc');
    expect(s.activeMs(10_000)).toBe(0);
    s.type('a', 10_000);
    expect(s.activeMs(10_000)).toBe(0);
    expect(s.activeMs(11_000)).toBe(1000);
  });

  it('pauses after 5 seconds without input and doesn’t count the rest', () => {
    const s = session('abc');
    s.type('a', 0);
    expect(s.paused(4999)).toBe(false);
    expect(s.paused(5000)).toBe(true);
    expect(s.activeMs(60_000)).toBe(5000);
    s.type('b', 60_000);
    s.type('c', 61_000);
    expect(s.activeMs(70_000)).toBe(6000);
  });

  it('holds the clock while paused, resuming at the next key', () => {
    const s = session('abc');
    s.type('a', 0);
    s.hold(2000);
    expect(s.paused(2000)).toBe(true);
    expect(s.activeMs(30_000)).toBe(2000);
    s.type('b', 30_000);
    expect(s.held).toBe(false);
    s.type('c', 31_000);
    expect(s.activeMs(31_000)).toBe(3000);
  });

  it('stops the clock when the page is finished', () => {
    const s = session('ab');
    s.type('a', 0);
    s.type('b', 1000);
    expect(s.activeMs(50_000)).toBe(1000);
    expect(s.paused(50_000)).toBe(false);
  });
});

describe('numbers', () => {
  it('match a hand-checked example', () => {
    // 25 characters typed correctly in 30 seconds: (25 / 5) / 0.5 min = 10 WPM.
    const text = 'the quick brown fox jumps';
    const s = session(text);
    text.split('').forEach((key, i) => s.type(key, (i * 30_000) / (text.length - 1)));
    const numbers = s.numbers(30_000);
    expect(numbers.correctChars).toBe(25);
    expect(numbers.activeMs).toBe(30_000);
    expect(numbers.wpm).toBeCloseTo(10, 10);
    expect(numbers.accuracy).toBe(1);
  });

  it('count fixed mistakes against accuracy but not speed', () => {
    // Typed "cxat": 4 keystrokes, 3 right; the word ends correct, so 3 correct characters.
    const s = session('cat');
    s.type('c', 0);
    s.type('x', 6000);
    s.deleteChar(12_000);
    s.type('a', 18_000);
    s.type('t', 24_000);
    const numbers = s.numbers(24_000);
    expect(numbers.keystrokes).toBe(4);
    expect(numbers.mistakes).toBe(1);
    expect(numbers.accuracy).toBe(0.75);
    expect(numbers.correctChars).toBe(3);
    // 24 s typed but each gap is capped at the 5 s idle limit: 4 gaps → 20 s.
    expect(numbers.activeMs).toBe(20_000);
    expect(numbers.wpm).toBeCloseTo(3 / 5 / (20 / 60), 10);
    expect(numbers.rawWpm).toBeCloseTo(4 / 5 / (20 / 60), 10);
  });

  it('report 100% accuracy and 0 WPM before typing', () => {
    expect(session('abc').numbers(0)).toMatchObject({ wpm: 0, accuracy: 1, keystrokes: 0 });
  });
});

describe('key statistics', () => {
  it('total attempts, misses and timing per key and per pair', () => {
    const s = session('aba');
    s.type('a', 0);
    s.type('x', 300);
    s.type('a', 5300);
    expect(s.keys.get('a')).toEqual({ attempts: 2, misses: 0, timedMs: 0, timedAttempts: 0 });
    expect(s.keys.get('b')).toEqual({ attempts: 1, misses: 1, timedMs: 300, timedAttempts: 1 });
    expect(s.pairs.get('ab')).toEqual({ attempts: 1, misses: 1, timedMs: 300, timedAttempts: 1 });
    expect(s.pairs.get('ba')?.timedAttempts).toBe(0);
    expect([...s.missedWords]).toEqual([0]);
  });
});

describe('snapshots', () => {
  it('puts a part-typed page back exactly, with the clock stopped until the next key', () => {
    const first = session(['One two', 'three']);
    const end = typeAll(first, 'Onx tw');
    const saved = JSON.parse(JSON.stringify(first.snapshot(end))) as ReturnType<
      TypingSession['snapshot']
    >;

    const again = session(['One two', 'three']);
    expect(again.restore(saved)).toBe(true);
    expect(view(again)).toBe(view(first));
    expect(again.cursor).toBe(first.cursor);
    expect(again.typedAs[2]).toBe('x');
    expect(again.numbers(99_999)).toEqual(first.numbers(end));
    expect(again.paused(99_999)).toBe(true);

    // A long time later, typing goes on and the time away isn't counted.
    typeAll(again, 'o\nthree', 100_000);
    expect(again.finished).toBe(true);
    expect(again.numbers(0).activeMs).toBe(first.numbers(end).activeMs + 6 * 200);
    expect(again.numbers(0).mistakes).toBe(1);
    expect([...again.missedWords]).toEqual([0]);
  });

  it('refuses a snapshot of other text', () => {
    const first = session('Short');
    typeAll(first, 'Sh');
    const other = session('Something longer');
    expect(other.restore(first.snapshot(1000))).toBe(false);
    expect(other.started).toBe(false);
  });
});
