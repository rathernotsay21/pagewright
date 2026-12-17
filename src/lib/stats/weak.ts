import type { KeyTotals } from '../engine/session';
import type { WeakSpots } from './types';

/** A US keyboard's rows, as the heat map draws them. Other layouts come later. */
export const keyboardRows: readonly (readonly string[])[] = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', '\\'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
  ['space'],
];

/** Characters typed with Shift, or set by the book in a form the keyboard doesn't have. */
const sameKey: Readonly<Record<string, string>> = {
  '~': '`',
  '!': '1',
  '@': '2',
  '#': '3',
  $: '4',
  '%': '5',
  '^': '6',
  '&': '7',
  '*': '8',
  '(': '9',
  ')': '0',
  _: '-',
  '+': '=',
  '{': '[',
  '}': ']',
  '|': '\\',
  ':': ';',
  '"': "'",
  '<': ',',
  '>': '.',
  '?': '/',
  '‘': "'",
  '’': "'",
  '“': "'",
  '”': "'",
  '–': '-',
  '—': '-',
  '…': '.',
};

/** The key on the keyboard a character is typed with. */
export function keyFor(char: string): string {
  if (char === 'space' || char === 'return') return char;
  const plain = char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return sameKey[plain] ?? plain;
}

/** A key needs this many presses before its miss rate means much. */
export const fewestAttempts = 20;

export interface KeyHeat {
  readonly key: string;
  readonly attempts: number;
  readonly misses: number;
  /** Misses ÷ presses; undefined with too few presses to judge. */
  readonly missRate: number | undefined;
}

export function keyHeat(spots: WeakSpots): Map<string, KeyHeat> {
  const merged = new Map<string, KeyTotals>();
  for (const [char, totals] of spots.keys) {
    const key = keyFor(char);
    const had = merged.get(key) ?? { attempts: 0, misses: 0, timedMs: 0, timedAttempts: 0 };
    merged.set(key, {
      attempts: had.attempts + totals.attempts,
      misses: had.misses + totals.misses,
      timedMs: had.timedMs + totals.timedMs,
      timedAttempts: had.timedAttempts + totals.timedAttempts,
    });
  }
  return new Map(
    [...merged].map(([key, { attempts, misses }]) => [
      key,
      {
        key,
        attempts,
        misses,
        missRate: attempts >= fewestAttempts ? misses / attempts : undefined,
      },
    ]),
  );
}

export interface SlowPair {
  readonly pair: string;
  readonly averageMs: number;
  readonly attempts: number;
}

/** Letter pairs that take longest from the first key to the second, slowest first. */
export function slowestPairs(spots: WeakSpots, count = 8, fewest = 10): SlowPair[] {
  return spots.pairs
    .filter(([pair, totals]) => /^\p{L}{2}$/u.test(pair) && totals.timedAttempts >= fewest)
    .map(([pair, totals]) => ({
      pair,
      averageMs: totals.timedMs / totals.timedAttempts,
      attempts: totals.attempts,
    }))
    .sort((a, b) => b.averageMs - a.averageMs || (a.pair < b.pair ? -1 : 1))
    .slice(0, count);
}

/** A source of numbers from 0 up to (not including) 1, so tests can fix the order. */
export type Random = () => number;

function pick<T>(items: readonly T[], random: Random): T | undefined {
  return items[Math.floor(random() * items.length)];
}

/**
 * A minute of practice: the most-missed words, the most-missed coming up most often, mixed with
 * words from the reader's books that hold their slowest letter pairs. Lines of about ten words.
 */
export function weakWordsDrill(
  missed: WeakSpots['words'],
  slow: readonly SlowPair[],
  bookWords: readonly string[],
  random: Random,
  count = 120,
): string[] {
  const weighted: string[] = [];
  for (const { word, misses } of missed.slice(0, 25)) {
    for (let i = 0; i < Math.min(misses, 4); i++) weighted.push(word);
  }
  const pairWords = [
    ...new Set(
      bookWords.filter(
        (word) => word.length > 2 && slow.some(({ pair }) => word.toLowerCase().includes(pair)),
      ),
    ),
  ];
  const pool = weighted.length >= 20 ? weighted : [...weighted, ...pairWords.slice(0, 60)];
  if (pool.length === 0) return [];
  const words: string[] = [];
  while (words.length < count) {
    const word = pick(pool, random) ?? '';
    // Never the same word twice running: that drills the fingers, not the reading.
    if (word !== words.at(-1) || new Set(pool).size === 1) words.push(word);
  }
  const lines: string[] = [];
  for (let i = 0; i < words.length; i += 10) lines.push(words.slice(i, i + 10).join(' '));
  return lines;
}

/** A short drill for one missed word: the word on its own, then in the words around it. */
export function oneWordDrill(word: string): string[] {
  return [Array.from({ length: 8 }, () => word).join(' ')];
}

/** Words in a text, for building drills: letters only, punctuation at the edges dropped. */
export function wordsIn(text: string): string[] {
  return text
    .split(/\s+/u)
    .map((word) => word.replace(/^\P{L}+|\P{L}+$/gu, ''))
    .filter((word) => /^\p{L}[\p{L}'’-]*$/u.test(word));
}
