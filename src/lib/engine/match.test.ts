import { describe, expect, it } from 'vitest';
import { couldBecome, isPunctuation, isTypable, matches, sameScript } from './match';

const strict = { ignoreAccents: false, ignoreCase: false };

describe('matches', () => {
  it.each([
    ['a', 'a', true],
    ['a', 'b', false],
    ['A', 'a', false],
    ['é', 'é', true],
    ['é', 'e\u0301', true], // the same letter, decomposed
    ['é', 'e', false],
    ['’', "'", true],
    ['‘', "'", true],
    ['ʼ', "'", true],
    ['“', '"', true],
    ['»', '"', true],
    ['—', '-', true],
    ['–', '-', true],
    ['−', '-', true],
    ['—', "'", false],
    ['’', '"', false],
    ['。', '。', true],
    ['。', '.', true],
    ['，', ',', true],
    ['、', ',', true],
    ['、', '，', false],
    ['！', '!', true],
    ['〜', '～', true],
    ['「', '」', false],
  ])('%s against %s is %s', (expected, typed, result) => {
    expect(matches(expected, typed, strict)).toBe(result);
  });

  it('accepts unaccented letters when asked', () => {
    const lenient = { ignoreAccents: true, ignoreCase: false };
    expect(matches('é', 'e', lenient)).toBe(true);
    expect(matches('ữ', 'u', lenient)).toBe(true);
    expect(matches('ñ', 'n', lenient)).toBe(true);
    expect(matches('É', 'e', lenient)).toBe(false);
  });

  it('ignores capitalization when asked', () => {
    const caseless = { ignoreAccents: false, ignoreCase: true };
    expect(matches('A', 'a', caseless)).toBe(true);
    expect(matches('a', 'A', caseless)).toBe(true);
    expect(matches('É', 'e', caseless)).toBe(false);
  });
});

describe('isTypable', () => {
  it.each(['a', 'Z', 'é', 'ữ', 'ж', '7', ' ', '.', '?', '’', '—', '«', '$', '~'])(
    '%s can be typed',
    (char) => {
      expect(isTypable(char)).toBe(true);
    },
  );

  it.each(['。', '、', '，', '？', '！', '：', '；', '（', '「', '』', '《', '】', '・', '〜'])(
    '%s can be typed with a Chinese or Japanese input method',
    (char) => {
      expect(isTypable(char)).toBe(true);
    },
  );

  it.each(['†', '§', '½', '×', '¶', '©', '•'])('%s is skipped', (char) => {
    expect(isTypable(char)).toBe(false);
  });
});

describe('isPunctuation', () => {
  it('knows punctuation from letters', () => {
    expect(isPunctuation(',')).toBe(true);
    expect(isPunctuation('’')).toBe(true);
    expect(isPunctuation('a')).toBe(false);
  });
});

describe('couldBecome', () => {
  const strict = { ignoreAccents: false, ignoreCase: false };
  it.each([
    ['ệ', 'e', true],
    ['ệ', 'ê', true],
    ['ệ', 'ẹ', true],
    ['ệ', 'ế', false],
    ['ệ', 'a', false],
    ['đ', 'd', true],
    ['Đ', 'D', true],
    ['ư', 'u', true],
    ['한', 'ㅎ', true],
    ['한', '하', true],
    ['한', '호', false],
    ['가', '갑', true],
    ['갈', '갋', true],
    ['é', '´', true],
    ['e', 'é', false],
  ])('%s from %s: %s', (expected, composing, result) => {
    expect(couldBecome(expected, composing, strict)).toBe(result);
  });

  it('ignores case when asked', () => {
    expect(couldBecome('Ệ', 'e', { ignoreAccents: false, ignoreCase: true })).toBe(true);
  });
});

describe('sameScript', () => {
  it.each([
    ['a', 'ệ', true],
    ['z', '中', false],
    ['に', '日', false],
    ['ㅎ', '한', true],
    [',', '中', true],
    ['б', 'b', false],
  ])('%s and %s: %s', (a, b, result) => {
    expect(sameScript(a, b)).toBe(result);
  });
});
