import { describe, expect, it } from 'vitest';
import { isPunctuation, isTypable, matches } from './match';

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
