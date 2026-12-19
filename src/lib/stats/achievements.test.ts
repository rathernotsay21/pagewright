import { describe, expect, it } from 'vitest';
import { achievements, earnedBy, towardEach } from './achievements';
import type { Typed } from './types';

const typed = (extra: Partial<Typed>): Typed => ({
  kind: 'page',
  bookId: 1,
  detail: 0,
  finishedAt: 1,
  activeMs: 60_000,
  characters: 1000,
  correct: 980,
  wpm: 40,
  accuracy: 0.95,
  ...extra,
});

const none = { history: [], booksFinished: 0, bestStreak: 0, chapterFinished: false };

describe('achievements', () => {
  it('lists ten, each with its own id', () => {
    expect(achievements).toHaveLength(10);
    expect(new Set(achievements.map(({ id }) => id)).size).toBe(10);
  });

  it('earns nothing before any typing', () => {
    expect(earnedBy(none)).toEqual([]);
  });

  it('earns each from what was typed', () => {
    expect(earnedBy({ ...none, history: [typed({})] })).toEqual(['first-page']);
    expect(earnedBy({ ...none, chapterFinished: true })).toEqual(['first-chapter']);
    expect(earnedBy({ ...none, booksFinished: 1 })).toEqual(['first-book']);
    expect(earnedBy({ ...none, bestStreak: 30 })).toEqual(['streak-7', 'streak-30']);
    expect(earnedBy({ ...none, history: [typed({ kind: 'test', wpm: 61 })] })).toEqual([
      'wpm-60',
      'first-test',
    ]);
    expect(earnedBy({ ...none, history: [typed({ kind: 'drill', wpm: 80 })] })).toEqual([
      'first-drill',
    ]);
    expect(earnedBy({ ...none, history: [typed({ accuracy: 0.98 })] })).toContain('clean-page');
    const hundred = Array.from({ length: 100 }, () => typed({}));
    expect(earnedBy({ ...none, history: hundred })).toContain('pages-100');
  });

  it('doesn’t count a short page end toward speed or accuracy', () => {
    const short = typed({ characters: 50, wpm: 90, accuracy: 1 });
    expect(earnedBy({ ...none, history: [short] })).toEqual(['first-page']);
  });
});

describe('progress toward achievements', () => {
  const start = { history: [], furthestBook: 0, currentStreak: 0 };

  it('counts from nothing', () => {
    const toward = towardEach(start);
    expect(toward['pages-100']).toEqual({ done: 0, of: 100 });
    expect(toward['streak-7']).toEqual({ done: 0, of: 7 });
    expect(toward['first-page']).toBeUndefined();
  });

  it('counts pages, streak days, the furthest book and the bests', () => {
    const toward = towardEach({
      history: [
        typed({ wpm: 52.7, accuracy: 0.964 }),
        typed({ kind: 'test', wpm: 55 }),
        // Drills and short page ends don't count toward speed or accuracy.
        typed({ kind: 'drill', wpm: 90 }),
        typed({ characters: 50, wpm: 80, accuracy: 1 }),
      ],
      furthestBook: 0.42,
      currentStreak: 12,
    });
    expect(toward['pages-100']).toEqual({ done: 2, of: 100 });
    expect(toward['streak-7']).toEqual({ done: 7, of: 7 });
    expect(toward['streak-30']).toEqual({ done: 12, of: 30 });
    expect(toward['first-book']).toEqual({ done: 0.42, of: 1 });
    expect(toward['wpm-60']).toEqual({ done: 55, of: 60 });
    expect(toward['clean-page']).toEqual({ done: 0.964, of: 0.98 });
  });
});
