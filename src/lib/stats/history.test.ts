import { describe, expect, it } from 'vitest';
import {
  addDays,
  bestsOf,
  byDay,
  calendarOf,
  dailySeries,
  dayOf,
  levelOf,
  streaksOf,
  totalsOf,
  weekdayOf,
} from './history';
import type { Typed } from './types';

/** A local time: year, month (1-12), day, hour. */
const at = (year: number, month: number, date: number, hour = 12) =>
  new Date(year, month - 1, date, hour).getTime();

function page(finishedAt: number, wpm = 40, extra: Partial<Typed> = {}): Typed {
  const characters = 1500;
  return {
    kind: 'page',
    bookId: 1,
    detail: 0,
    finishedAt,
    activeMs: (characters / 5 / wpm) * 60_000,
    characters,
    correct: characters,
    wpm,
    accuracy: 0.96,
    ...extra,
  };
}

describe('days', () => {
  it('counts in local time, across months and years', () => {
    expect(dayOf(at(2026, 12, 17, 23))).toBe('2026-12-17');
    expect(dayOf(at(2026, 12, 18, 0))).toBe('2026-12-18');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(weekdayOf('2026-12-17')).toBe(4);
  });

  it('weights a day’s speed by time and its accuracy by characters', () => {
    const slow = page(at(2026, 12, 17, 9), 30);
    const fast = page(at(2026, 12, 17, 20), 60, { accuracy: 1, characters: 500, correct: 500 });
    const day = byDay([slow, fast]).get('2026-12-17');
    expect(day?.pages).toBe(2);
    const minutes = (slow.activeMs + fast.activeMs) / 60_000;
    expect(day?.wpm).toBeCloseTo((1500 + 500) / 5 / minutes);
    expect(day?.accuracy).toBeCloseTo((1500 * 0.96 + 500) / 2000);
  });
});

describe('streaks', () => {
  const now = at(2026, 12, 17, 10);

  it('counts days in a row with the goal met, and today stays open until it ends', () => {
    const history = [14, 15, 16].map((date) => page(at(2026, 12, date)));
    expect(streaksOf(byDay(history), 1, now)).toEqual({
      current: 3,
      best: 3,
      today: 0,
      metToday: false,
    });
    const typedToday = [...history, page(at(2026, 12, 17, 8))];
    expect(streaksOf(byDay(typedToday), 1, now).current).toBe(4);
  });

  it('breaks on a missed day and keeps the best run', () => {
    const history = [1, 2, 3, 4, 5, 10, 16, 17].map((date) => page(at(2026, 12, date, 8)));
    const streaks = streaksOf(byDay(history), 1, now);
    expect(streaks.current).toBe(2);
    expect(streaks.best).toBe(5);
  });

  it('needs the whole goal; tests and drills don’t count toward it', () => {
    const history = [
      page(at(2026, 12, 16)),
      page(at(2026, 12, 16, 13)),
      page(at(2026, 12, 15)),
      { ...page(at(2026, 12, 15, 13)), kind: 'test' as const },
    ];
    expect(streaksOf(byDay(history), 2, now).current).toBe(1);
  });
});

describe('charts', () => {
  it('gives each day its speed and a 7-day average that skips empty days', () => {
    const history = [page(at(2026, 12, 10), 40), page(at(2026, 12, 16), 60)];
    const { wpm } = dailySeries(byDay(history), at(2026, 12, 17), 10);
    expect(wpm).toHaveLength(10);
    expect(wpm.at(-1)).toMatchObject({ day: '2026-12-17', value: undefined });
    expect(wpm.at(-1)?.average).toBeCloseTo(60);
    expect(wpm.find((point) => point.day === '2026-12-16')?.average).toBeCloseTo(
      3000 / 5 / (1500 / 5 / 40 + 1500 / 5 / 60),
    );
    expect(wpm[0]).toMatchObject({ day: '2026-12-08', value: undefined, average: undefined });
  });

  it('lays a year out in weeks, Sunday first, ending this week', () => {
    const weeks = calendarOf(byDay([page(at(2026, 12, 17), 40)]), at(2026, 12, 17));
    expect(weeks).toHaveLength(53);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    const last = weeks.at(-1) ?? [];
    expect(last[0]?.day).toBe('2026-12-13');
    expect(last[4]).toMatchObject({ day: '2026-12-17', pages: 1, level: 2, future: false });
    expect(last[5]?.future).toBe(true);
  });
});

describe('bests and totals', () => {
  it('leaves short pages out of bests and keeps one per book and test length', () => {
    const history: Typed[] = [
      page(1, 50),
      page(2, 90, { characters: 40, correct: 40 }),
      page(3, 55, { bookId: 2, accuracy: 0.99 }),
      { ...page(4, 70), kind: 'test', detail: 60, bookId: null },
      { ...page(5, 65), kind: 'test', detail: 60, bookId: null },
    ];
    const bests = bestsOf(history);
    expect(bests.page?.wpm).toBe(55);
    expect(bests.accuracy?.accuracy).toBe(0.99);
    expect(bests.books.get(1)?.wpm).toBe(50);
    expect(bests.tests.get(60)?.wpm).toBe(70);
    expect(totalsOf(history)).toMatchObject({ pages: 3, tests: 2, words: Math.floor(6040 / 5) });
  });

  it('raises levels a little more slowly each time', () => {
    expect(levelOf(0)).toEqual({ level: 1, from: 0, to: 2000 });
    expect(levelOf(1999).level).toBe(1);
    expect(levelOf(2000).level).toBe(2);
    expect(levelOf(162_000)).toEqual({ level: 10, from: 162_000, to: 200_000 });
    expect(levelOf(161_999).level).toBe(9);
  });
});
