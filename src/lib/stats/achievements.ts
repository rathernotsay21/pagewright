import { shortestBest } from './history';
import type { Typed } from './types';

export type AchievementId =
  | 'first-page'
  | 'first-chapter'
  | 'first-book'
  | 'streak-7'
  | 'streak-30'
  | 'pages-100'
  | 'wpm-60'
  | 'clean-page'
  | 'first-test'
  | 'first-drill';

export interface Achievement {
  readonly id: AchievementId;
  readonly title: string;
  /** What earns it, in a sentence. */
  readonly how: string;
}

export const achievements: readonly Achievement[] = [
  { id: 'first-page', title: 'First page', how: 'Finish a page of a book.' },
  { id: 'first-chapter', title: 'First chapter', how: 'Finish every page of a chapter.' },
  { id: 'first-book', title: 'The End', how: 'Finish a whole book.' },
  { id: 'streak-7', title: 'A week of pages', how: 'Meet your daily goal 7 days in a row.' },
  { id: 'streak-30', title: 'A month of pages', how: 'Meet your daily goal 30 days in a row.' },
  { id: 'pages-100', title: 'A hundred pages', how: 'Finish 100 pages.' },
  { id: 'wpm-60', title: 'Sixty', how: 'Type a page or a test at 60 wpm or faster.' },
  { id: 'clean-page', title: 'Clean page', how: 'Type a full page at 98% accuracy or better.' },
  { id: 'first-test', title: 'Against the clock', how: 'Finish a typing test.' },
  { id: 'first-drill', title: 'Weak words, stronger', how: 'Finish a weak-words drill.' },
];

/** What the achievements are judged on. Chapters finished are reported as they happen. */
export interface Progress {
  readonly history: readonly Typed[];
  readonly booksFinished: number;
  readonly bestStreak: number;
  readonly chapterFinished: boolean;
}

/** The achievements `progress` earns, in the order they are listed. */
export function earnedBy(progress: Progress): AchievementId[] {
  const { history } = progress;
  const pages = history.filter((typed) => typed.kind === 'page');
  const full = (typed: Typed) => typed.characters >= shortestBest;
  const checks: Record<AchievementId, boolean> = {
    'first-page': pages.length > 0,
    'first-chapter': progress.chapterFinished,
    'first-book': progress.booksFinished > 0,
    'streak-7': progress.bestStreak >= 7,
    'streak-30': progress.bestStreak >= 30,
    'pages-100': pages.length >= 100,
    'wpm-60': history.some((typed) => typed.kind !== 'drill' && full(typed) && typed.wpm >= 60),
    'clean-page': pages.some((typed) => full(typed) && typed.accuracy >= 0.98),
    'first-test': history.some((typed) => typed.kind === 'test'),
    'first-drill': history.some((typed) => typed.kind === 'drill'),
  };
  return achievements.filter(({ id }) => checks[id]).map(({ id }) => id);
}

/** How far along a not-yet-earned achievement is, where that can be counted. */
export interface Toward {
  readonly done: number;
  readonly of: number;
}

/** What progress toward the countable achievements is judged on. */
export interface Standing {
  readonly history: readonly Typed[];
  /** The furthest any unfinished book on the shelf has been typed, 0 to 1. */
  readonly furthestBook: number;
  /** Days in a row with the goal met, up to today. */
  readonly currentStreak: number;
}

/**
 * Progress toward each achievement that has a count to show: streak days, pages, best speed, best
 * accuracy, the furthest book. One-off firsts (a page, a chapter, a test, a drill) have none.
 */
export function towardEach(standing: Standing): Partial<Record<AchievementId, Toward>> {
  const { history } = standing;
  const pages = history.filter((typed) => typed.kind === 'page');
  const full = (typed: Typed) => typed.characters >= shortestBest;
  let fastest = 0;
  let cleanest = 0;
  for (const typed of history) {
    if (!full(typed)) continue;
    if (typed.kind !== 'drill') fastest = Math.max(fastest, typed.wpm);
    if (typed.kind === 'page') cleanest = Math.max(cleanest, typed.accuracy);
  }
  return {
    'first-book': { done: Math.min(1, standing.furthestBook), of: 1 },
    'streak-7': { done: Math.min(7, standing.currentStreak), of: 7 },
    'streak-30': { done: Math.min(30, standing.currentStreak), of: 30 },
    'pages-100': { done: Math.min(100, pages.length), of: 100 },
    'wpm-60': { done: Math.min(60, Math.floor(fastest)), of: 60 },
    'clean-page': { done: Math.min(0.98, cleanest), of: 0.98 },
  };
}
