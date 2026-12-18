import type { RecentPage } from './types';

/** Shorter than this, a page has too little typing to give a speed (Recent shows "–"). */
export const minStatsMs = 2000;

/**
 * One entry per book, newest first, from pages typed newest first. Each keeps the time and
 * chapter of the book's latest page, and the stats of its latest page with enough typing to
 * measure, so a page only just opened doesn't blank the numbers.
 */
export function recentBooks(pages: readonly RecentPage[]): RecentPage[] {
  const books = new Map<number, RecentPage>();
  const measured = new Set<number>();
  for (const page of pages) {
    const latest = books.get(page.bookId);
    if (!latest) {
      books.set(page.bookId, page);
      if (page.activeMs >= minStatsMs) measured.add(page.bookId);
    } else if (!measured.has(page.bookId) && page.activeMs >= minStatsMs) {
      const { activeMs, wpm, accuracy } = page;
      books.set(page.bookId, { ...latest, activeMs, wpm, accuracy });
      measured.add(page.bookId);
    }
  }
  return [...books.values()];
}
