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

describe('Vietnamese typing programs that send Backspace and the new letter', () => {
  /**
   * Each step is a key 200 ms after the last one: a letter, or "<n>letters" for a change that
   * takes back n letters first. "~" is the blank that OpenKey sends before it.
   */
  function unikey(s: TypingSession, steps: string): number {
    let now = 0;
    for (const step of steps.split(' ')) {
      const [, back, letters = step] = /^~?<(\d)>(.+)$/.exec(step) ?? [];
      if (step.startsWith('~')) s.type('\u202F', (now += 2));
      for (let i = 0; i < Number(back ?? 0); i++) s.deleteChar((now += 2));
      for (const letter of letters) s.type(letter === '_' ? ' ' : letter, (now += 2));
      now += 200;
    }
    return now;
  }
  // "Người được" in Telex, nguwowif dduwowcj, as each program sends it on Windows.
  const programs = {
    UniKey: 'N g u <1>ư o <1>ơ i <2>ời _ d <1>đ u <1>ư o <1>ơ c <2>ợc .',
    OpenKey: 'N g u ~<2>ư o ~<3>ươ i ~<3>ời _ d ~<2>đ u ~<2>ư o ~<3>ươ c ~<3>ợc .',
  };
  const modes = ['free', 'fix-words', 'stop'] as const;

  it.each(
    Object.entries(programs).flatMap(([name, steps]) =>
      modes.map((errorMode) => ({ name, steps, errorMode })),
    ),
  )('counts no mistakes ($name, $errorMode)', ({ steps, errorMode }) => {
    const s = session('Người được.', { errorMode });
    const now = unikey(s, steps);
    expect(s.states.every((state) => state === 'correct')).toBe(true);
    expect(s.finished).toBe(true);
    expect(s.missedWords.size).toBe(0);
    expect(s.numbers(now)).toMatchObject({ keystrokes: 11, mistakes: 0, accuracy: 1 });
    expect([...s.keys.values(), ...s.pairs.values()].every((key) => key.misses === 0)).toBe(true);
    expect(s.keys.get('ờ')?.attempts).toBe(1);
  });

  it('still counts a wrong letter or mark', () => {
    const s = session('ăn');
    const now = unikey(s, 'a <1>â n');
    expect(view(s)).toBe('wc');
    expect(s.numbers(now)).toMatchObject({ keystrokes: 2, mistakes: 1 });
    expect([...s.missedWords]).toEqual([0]);
  });

  it('counts a letter fixed by hand', () => {
    const s = session('ăn');
    s.type('a', 0);
    s.deleteChar(200);
    s.type('ă', 400);
    expect(s.states[0]).toBe('corrected');
    expect(s.numbers(400)).toMatchObject({ keystrokes: 2, mistakes: 1 });
    expect(s.unfinished()).toEqual([]);
  });

  it('knows which letters may still change, once a program has changed one', () => {
    const s = session('ười kia', { errorMode: 'stop' });
    unikey(s, 'u');
    expect(s.unfinished()).toEqual([]);
    unikey(s, '<1>ư o');
    expect(s.unfinished()).toEqual([1]);
    expect(s.cursor).toBe(2);
    unikey(s, 'i');
    expect(s.type(' ', 2000)).toEqual({ kind: 'refused', word: 0 });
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

describe('text still being composed', () => {
  const marks = (s: TypingSession, text: string) =>
    s
      .preview(text)
      .marks.map(({ mark }) => mark[0])
      .join('');

  it('judges Vietnamese Telex letter by letter on its way to the word', () => {
    const s = session('được rồi');
    // d d u o w c j: each step as the input method shows it.
    expect(marks(s, 'd')).toBe('p');
    expect(marks(s, 'đ')).toBe('r');
    expect(marks(s, 'đu')).toBe('rp');
    expect(marks(s, 'đuo')).toBe('rpp');
    expect(marks(s, 'đươ')).toBe('rrp');
    expect(marks(s, 'đươc')).toBe('rrpr');
    expect(marks(s, 'được')).toBe('rrrr');
    expect(s.preview('được').end).toBe(4);
    expect(marks(s, 'đx')).toBe('rw');
    // Nothing changed: preview only looks.
    expect(view(s)).toBe('pppppppp');
    expect(s.cursor).toBe(0);
  });

  it('starts from the cursor and steps over skipped characters', () => {
    const s = session('Ồ, vậy à');
    s.type('Ồ', 0);
    expect(s.preview(',').marks).toEqual([{ index: 1, mark: 'right' }]);
    s.type(',', 100);
    expect(s.preview(' vâ')).toEqual({
      marks: [
        { index: 2, mark: 'right' },
        { index: 3, mark: 'right' },
        { index: 4, mark: 'partial' },
      ],
      end: 5,
      rest: '',
    });
  });

  it('follows Korean syllables, including a consonant that will move on', () => {
    const s = session('가방 한');
    expect(marks(s, 'ㄱ')).toBe('p');
    expect(marks(s, '가')).toBe('r');
    // ㅂ sits on 가 until the vowel after it moves it to the next syllable.
    expect(marks(s, '갑')).toBe('p');
    expect(marks(s, '갓')).toBe('p');
    expect(marks(s, '거')).toBe('w');
    s.type('가', 0);
    expect(marks(s, '방')).toBe('r');
    const t = session('갈비');
    expect(marks(t, '갋')).toBe('p');
  });

  it('leaves pinyin and kana over Chinese and kanji to the input method until converted', () => {
    const chinese = session('中国人');
    expect(chinese.preview('zhong guo')).toEqual({ marks: [], end: 0, rest: 'zhong guo' });
    expect(chinese.preview('中国')).toEqual({
      marks: [
        { index: 0, mark: 'right' },
        { index: 1, mark: 'right' },
      ],
      end: 2,
      rest: '',
    });
    const japanese = session('にほんご');
    expect(japanese.preview('にh')).toEqual({
      marks: [{ index: 0, mark: 'right' }],
      end: 1,
      rest: 'h',
    });
    expect(session('日本').preview('にほん').rest).toBe('にほん');
  });

  it('takes the punctuation a Chinese or Japanese input method types', () => {
    const s = session('你好。我们');
    s.type('你好', 0);
    expect(marks(s, '。')).toBe('r');
    s.type('。', 100);
    s.type('我们', 200);
    expect(view(s)).toBe('ccccc');
    expect(s.finished).toBe(true);
  });

  it('doesn’t call a Chinese input method’s passing guess a mistake', () => {
    // libpinyin shows its best guess while pinyin is typed: "z" shows 在, "zho" shows 中哦.
    expect(marks(session('中文'), '在')).toBe('o');
    expect(marks(session('中文'), '中哦')).toBe('ro');
  });

  it('waits on a dead key’s mark', () => {
    expect(marks(session('café'), 'caf´')).toBe('rrrp');
  });

  it('stops at the first mistake in stop mode', () => {
    expect(session('abc', { errorMode: 'stop' }).preview('xbc')).toEqual({
      marks: [{ index: 0, mark: 'wrong' }],
      end: 0,
      rest: '',
    });
  });

  it('keeps the clock running while composing, without judging anything', () => {
    const s = session('Việt');
    s.touch(0);
    s.touch(4000);
    expect(s.paused(8000)).toBe(false);
    s.type('Việt', 8500);
    expect(s.activeMs(8500)).toBe(8500);
    expect(s.numbers(8500).keystrokes).toBe(4);
  });

  it('times each committed letter from when it appeared while composing', () => {
    const s = session('ab việt');
    s.type('a', 0);
    s.type('b', 100);
    s.type(' ', 200);
    s.type('việt', 2000, [400, 600, 900, 1400]);
    expect(s.keys.get('v')?.timedMs).toBe(200);
    expect(s.pairs.get('iệ')?.timedMs).toBe(300);
    expect(s.pairs.get('ệt')?.timedMs).toBe(500);
  });
});
