import { describe, expect, it } from 'vitest';
import { seeded } from './demo';
import { keyFor, keyHeat, oneWordDrill, slowestPairs, weakWordsDrill, wordsIn } from './weak';
import type { WeakSpots } from './types';

const totals = (attempts: number, misses: number, ms = 150) => ({
  attempts,
  misses,
  timedMs: ms * attempts,
  timedAttempts: attempts,
});

describe('weak spots', () => {
  it('puts every character on the key that types it', () => {
    expect(keyFor('E')).toBe('e');
    expect(keyFor('é')).toBe('e');
    expect(keyFor('?')).toBe('/');
    expect(keyFor('’')).toBe("'");
    expect(keyFor('—')).toBe('-');
    expect(keyFor('space')).toBe('space');
  });

  it('merges a key’s characters and leaves keys with few presses unjudged', () => {
    const spots: WeakSpots = {
      keys: [
        ['/', totals(10, 1)],
        ['?', totals(10, 3)],
        ['q', totals(5, 5)],
      ],
      pairs: [],
      words: [],
    };
    const heat = keyHeat(spots);
    expect(heat.get('/')).toEqual({ key: '/', attempts: 20, misses: 4, missRate: 0.2 });
    expect(heat.get('q')?.missRate).toBeUndefined();
  });

  it('ranks letter pairs by time, ignoring spaces and rare pairs', () => {
    const spots: WeakSpots = {
      keys: [],
      pairs: [
        ['th', totals(50, 0, 120)],
        ['br', totals(50, 0, 300)],
        ['espace', totals(50, 0, 900)],
        ['zq', totals(3, 0, 999)],
      ],
      words: [],
    };
    expect(slowestPairs(spots).map(({ pair }) => pair)).toEqual(['br', 'th']);
  });

  it('builds a drill from missed words, with the most-missed most often', () => {
    const missed = [
      { word: 'curiosity', misses: 4 },
      { word: 'waistcoat', misses: 1 },
      { word: 'hole', misses: 1 },
    ];
    const lines = weakWordsDrill(missed, [], [], seeded(1), 100);
    const words = lines.join(' ').split(' ');
    expect(words).toHaveLength(100);
    expect(lines[0]?.split(' ')).toHaveLength(10);
    const count = (word: string) => words.filter((other) => other === word).length;
    expect(count('curiosity')).toBeGreaterThan(count('waistcoat'));
    expect(count('curiosity')).toBeGreaterThan(count('hole'));
    expect(words.some((word, i) => i > 0 && word === words[i - 1])).toBe(false);
  });

  it('fills a short list with book words that hold the slowest pairs', () => {
    const lines = weakWordsDrill(
      [{ word: 'rabbit', misses: 1 }],
      [{ pair: 'br', averageMs: 300, attempts: 40 }],
      ['bright', 'the', 'brown', 'cat'],
      seeded(2),
      30,
    );
    expect(new Set(lines.join(' ').split(' '))).toEqual(new Set(['rabbit', 'bright', 'brown']));
    expect(weakWordsDrill([], [], [], seeded(3))).toEqual([]);
  });

  it('drills one word on its own', () => {
    expect(oneWordDrill('Alice')).toEqual(['Alice Alice Alice Alice Alice Alice Alice Alice']);
  });

  it('finds words in text without the punctuation around them', () => {
    expect(wordsIn('“Oh dear! I shall be late,” 1865 rabbit-hole')).toEqual([
      'Oh',
      'dear',
      'I',
      'shall',
      'be',
      'late',
      'rabbit-hole',
    ]);
  });
});
