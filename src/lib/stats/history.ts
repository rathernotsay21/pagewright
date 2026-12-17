import type { Typed } from './types';

/**
 * Statistics worked out from everything typed. Days are the reader's local calendar days, so a
 * page typed at 11 pm counts for that evening wherever the computer is.
 */

/** A calendar day in local time, as YYYY-MM-DD. */
export function dayOf(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The day `count` days after (or before) a YYYY-MM-DD day, in local time. */
export function addDays(day: string, count: number): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  // Noon keeps clear of daylight-saving changes, which happen at night.
  return dayOf(new Date(year, month - 1, date + count, 12).getTime());
}

/** 0 for Sunday to 6 for Saturday. */
export function weekdayOf(day: string): number {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12).getDay();
}

export interface Day {
  readonly day: string;
  /** Book pages finished; tests and drills don't count toward the daily goal. */
  readonly pages: number;
  readonly activeMs: number;
  readonly correct: number;
  readonly characters: number;
  /** Weighted by time: correct characters ÷ 5 per minute over the whole day. */
  readonly wpm: number;
  /** Weighted by characters. */
  readonly accuracy: number;
}

export function byDay(history: readonly Typed[]): Map<string, Day> {
  const days = new Map<string, Day>();
  const sums = new Map<string, { accuracyChars: number }>();
  for (const typed of history) {
    const day = dayOf(typed.finishedAt);
    const had = days.get(day);
    const pages = (had?.pages ?? 0) + (typed.kind === 'page' ? 1 : 0);
    const activeMs = (had?.activeMs ?? 0) + typed.activeMs;
    const correct = (had?.correct ?? 0) + typed.correct;
    const characters = (had?.characters ?? 0) + typed.characters;
    const accuracyChars = (sums.get(day)?.accuracyChars ?? 0) + typed.accuracy * typed.characters;
    sums.set(day, { accuracyChars });
    days.set(day, {
      day,
      pages,
      activeMs,
      correct,
      characters,
      wpm: wpmOf(correct, activeMs),
      accuracy: characters > 0 ? accuracyChars / characters : 1,
    });
  }
  return days;
}

export function wpmOf(correct: number, activeMs: number): number {
  return activeMs > 0 ? correct / 5 / (activeMs / 60_000) : 0;
}

export interface Streaks {
  /** Days in a row, up to today, with the goal met. Today still counts as open until it ends. */
  readonly current: number;
  readonly best: number;
  /** Pages finished today, and whether that meets the goal. */
  readonly today: number;
  readonly metToday: boolean;
}

export function streaksOf(days: ReadonlyMap<string, Day>, goal: number, now: number): Streaks {
  const met = (day: string) => (days.get(day)?.pages ?? 0) >= goal;
  const goalDays = [...days.keys()].filter(met).sort();
  let best = 0;
  let run = 0;
  let previous: string | undefined;
  for (const day of goalDays) {
    run = previous !== undefined && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  const today = dayOf(now);
  let current = 0;
  // A streak isn't broken until today ends without the goal.
  let day = met(today) ? today : addDays(today, -1);
  while (met(day)) {
    current += 1;
    day = addDays(day, -1);
  }
  return { current, best, today: days.get(today)?.pages ?? 0, metToday: met(today) };
}

export interface Point {
  readonly day: string;
  /** Missing on days without typing. */
  readonly value: number | undefined;
  /** Over the 7 days ending here, weighted the same way as the day; missing if none typed. */
  readonly average: number | undefined;
}

/** Speed and accuracy for each of the last `count` days, ending today. */
export function dailySeries(
  days: ReadonlyMap<string, Day>,
  now: number,
  count: number,
): { wpm: Point[]; accuracy: Point[] } {
  const wpm: Point[] = [];
  const accuracy: Point[] = [];
  const end = dayOf(now);
  for (let offset = count - 1; offset >= 0; offset--) {
    const day = addDays(end, -offset);
    const here = days.get(day);
    let correct = 0;
    let activeMs = 0;
    let characters = 0;
    let accuracyChars = 0;
    for (let back = 0; back < 7; back++) {
      const earlier = days.get(addDays(day, -back));
      if (!earlier) continue;
      correct += earlier.correct;
      activeMs += earlier.activeMs;
      characters += earlier.characters;
      accuracyChars += earlier.accuracy * earlier.characters;
    }
    wpm.push({
      day,
      value: here?.wpm,
      average: activeMs > 0 ? wpmOf(correct, activeMs) : undefined,
    });
    accuracy.push({
      day,
      value: here?.accuracy,
      average: characters > 0 ? accuracyChars / characters : undefined,
    });
  }
  return { wpm, accuracy };
}

export interface CalendarDay {
  readonly day: string;
  readonly pages: number;
  readonly activeMs: number;
  /** 0 for no typing, then 1 to 4 by time practiced. */
  readonly level: 0 | 1 | 2 | 3 | 4;
  /** After today: drawn empty. */
  readonly future: boolean;
}

/** A year of days in weeks (Sunday first), ending with the week holding today. */
export function calendarOf(days: ReadonlyMap<string, Day>, now: number): CalendarDay[][] {
  const today = dayOf(now);
  const lastSunday = addDays(today, -weekdayOf(today));
  const start = addDays(lastSunday, -52 * 7);
  const weeks: CalendarDay[][] = [];
  for (let week = 0; week < 53; week++) {
    const column: CalendarDay[] = [];
    for (let weekday = 0; weekday < 7; weekday++) {
      const day = addDays(start, week * 7 + weekday);
      const here = days.get(day);
      const minutes = (here?.activeMs ?? 0) / 60_000;
      const level = !here ? 0 : minutes < 5 ? 1 : minutes < 15 ? 2 : minutes < 30 ? 3 : 4;
      column.push({
        day,
        pages: here?.pages ?? 0,
        activeMs: here?.activeMs ?? 0,
        level,
        future: day > today,
      });
    }
    weeks.push(column);
  }
  return weeks;
}

/** Pages shorter than this are left out of bests: a two-word page end proves little. */
export const shortestBest = 200;

export interface Best {
  readonly wpm: number;
  readonly accuracy: number;
  readonly finishedAt: number;
}

export interface Bests {
  /** Fastest page typed. */
  readonly page: Best | undefined;
  /** Most accurate page, the faster one breaking ties. */
  readonly accuracy: Best | undefined;
  /** Fastest test of each length, in seconds. */
  readonly tests: ReadonlyMap<number, Best>;
  /** Fastest page in each book. */
  readonly books: ReadonlyMap<number, Best>;
}

export function bestsOf(history: readonly Typed[]): Bests {
  let page: Best | undefined;
  let accuracy: Best | undefined;
  const tests = new Map<number, Best>();
  const books = new Map<number, Best>();
  for (const typed of history) {
    const best = { wpm: typed.wpm, accuracy: typed.accuracy, finishedAt: typed.finishedAt };
    if (typed.kind === 'test') {
      const had = tests.get(typed.detail);
      if (!had || typed.wpm > had.wpm) tests.set(typed.detail, best);
    }
    if (typed.kind !== 'page' || typed.characters < shortestBest) continue;
    if (!page || typed.wpm > page.wpm) page = best;
    if (
      !accuracy ||
      typed.accuracy > accuracy.accuracy ||
      (typed.accuracy === accuracy.accuracy && typed.wpm > accuracy.wpm)
    ) {
      accuracy = best;
    }
    if (typed.bookId !== null) {
      const had = books.get(typed.bookId);
      if (!had || typed.wpm > had.wpm) books.set(typed.bookId, best);
    }
  }
  return { page, accuracy, tests, books };
}

export interface Totals {
  /** Correct characters ÷ 5, the standard word. */
  readonly words: number;
  readonly pages: number;
  readonly tests: number;
  readonly activeMs: number;
  readonly correct: number;
}

export function totalsOf(history: readonly Typed[]): Totals {
  let correct = 0;
  let pages = 0;
  let tests = 0;
  let activeMs = 0;
  for (const typed of history) {
    correct += typed.correct;
    activeMs += typed.activeMs;
    if (typed.kind === 'page') pages += 1;
    if (typed.kind === 'test') tests += 1;
  }
  return { words: Math.floor(correct / 5), pages, tests, activeMs, correct };
}

export interface Level {
  readonly level: number;
  /** Correct characters at the start of this level and of the next. */
  readonly from: number;
  readonly to: number;
}

/**
 * Levels from correct characters typed. Each level asks a little more than the last: level 2 at
 * 2,000 characters (about a page), level 10 at 162,000 (a short novel), level 20 at 722,000.
 */
export function levelOf(correct: number): Level {
  const threshold = (level: number) => 2000 * (level - 1) ** 2;
  let level = Math.max(1, Math.floor(Math.sqrt(correct / 2000)) + 1);
  // Guard the edges against floating point.
  while (threshold(level + 1) <= correct) level += 1;
  while (level > 1 && threshold(level) > correct) level -= 1;
  return { level, from: threshold(level), to: threshold(level + 1) };
}
