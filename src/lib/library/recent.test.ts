import { describe, expect, it } from 'vitest';
import { recentBooks } from './recent';
import type { RecentPage } from './types';

const page = (bookId: number, finishedAt: number, extra: Partial<RecentPage> = {}): RecentPage => ({
  bookId,
  bookTitle: `Book ${String(bookId)}`,
  chapterTitle: `Chapter at ${String(finishedAt)}`,
  chapter: 1,
  start: finishedAt,
  finishedAt,
  activeMs: 60_000,
  wpm: finishedAt,
  accuracy: 0.9,
  finished: true,
  ...extra,
});

describe('recentBooks', () => {
  it('lists each book once, newest first, with its latest page', () => {
    const books = recentBooks([page(1, 50), page(2, 40), page(1, 30), page(1, 20), page(2, 10)]);
    expect(books.map((b) => [b.bookId, b.finishedAt, b.wpm])).toEqual([
      [1, 50, 50],
      [2, 40, 40],
    ]);
  });

  it('keeps the latest measured stats when the newest page was only just opened', () => {
    const [book] = recentBooks([
      page(1, 50, { activeMs: 1000, wpm: 0, accuracy: 1, finished: false }),
      page(1, 40, { wpm: 53, accuracy: 0.92 }),
      page(1, 30, { wpm: 49 }),
    ]);
    expect(book).toMatchObject({
      finishedAt: 50,
      chapterTitle: 'Chapter at 50',
      finished: false,
      wpm: 53,
      accuracy: 0.92,
      activeMs: 60_000,
    });
  });

  it('keeps an unmeasured page when the book has nothing better', () => {
    const [book] = recentBooks([page(1, 50, { activeMs: 500, wpm: 0 })]);
    expect(book?.activeMs).toBe(500);
  });
});
