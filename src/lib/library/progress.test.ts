import { describe, expect, it } from 'vitest';
import { paginateTexts } from '../import/paginate';
import {
  averageOf,
  bookProgress,
  isTyped,
  nextUntyped,
  pagesDone,
  percentOf,
  typedSpans,
} from './progress';

const words = (count: number) =>
  Array.from({ length: count }, (_, i) => `word${String(i)}${i % 12 === 11 ? '.' : ''}`).join(' ');
const chapters = [
  { text: 'Contents', skipped: true },
  { text: `One\n\n${words(600)}`, skipped: false },
  { text: `Two\n\n${words(300)}`, skipped: false },
];

describe('progress as character ranges', () => {
  it('merges pages that touch, overlap or leave only a space between them', () => {
    const [, spans] = typedSpans(chapters, [
      { chapter: 1, start: 0, end: 100 },
      { chapter: 1, start: 101, end: 200 },
      { chapter: 1, start: 150, end: 300 },
      { chapter: 1, start: 400, end: 500 },
    ]);
    expect(spans).toEqual([
      { start: 0, end: 300 },
      { start: 400, end: 500 },
    ]);
  });

  it('survives a change of page length', () => {
    const standard = paginateTexts(chapters, 'standard');
    const short = paginateTexts(chapters, 'short');
    // Type the first chapter in standard pages.
    const typed = standard.filter((page) => page.chapter === 1);
    const spans = typedSpans(chapters, typed);
    const text = chapters[1]?.text ?? '';
    // Every short page of that chapter now counts as typed, and none of the next chapter's.
    for (const page of short) {
      const done = isTyped(
        chapters[page.chapter]?.text ?? '',
        spans[page.chapter] ?? [],
        page.start,
        page.end,
      );
      expect(done).toBe(page.chapter === 1);
    }
    const progress = bookProgress(chapters, spans);
    expect(progress.chapters[1]).toEqual({ typed: text.length, total: text.length, done: true });
    expect(progress.chapters[0]).toEqual({ typed: 0, total: 0, done: false });
    expect(progress.fraction).toBeCloseTo(
      text.length / (text.length + (chapters[2]?.text.length ?? 0)),
    );
  });

  it('counts half a page as half typed, not done', () => {
    const spans = typedSpans(chapters, [{ chapter: 2, start: 0, end: 500 }]);
    const progress = bookProgress(chapters, spans);
    expect(progress.chapters[2]?.typed).toBe(500);
    expect(progress.chapters[2]?.done).toBe(false);
  });
});

describe('averageOf', () => {
  it('weights each page by its typing time', () => {
    expect(
      averageOf([
        { wpm: 40, accuracy: 0.9, activeMs: 60_000 },
        { wpm: 70, accuracy: 1, activeMs: 30_000 },
      ]),
    ).toEqual({ wpm: 50, accuracy: expect.closeTo(0.9333, 3) as number });
    expect(averageOf([])).toBeUndefined();
  });
});

describe('pagesDone and nextUntyped', () => {
  it('marks typed pages and finds the next one to type', () => {
    const pages = paginateTexts(chapters, 'short').map((page) => ({
      chapterIndex: page.chapter,
      start: page.start,
      end: page.end,
    }));
    const [first, second] = pages;
    if (!first || !second) throw new Error('expected pages');
    const spans = typedSpans(chapters, [
      { chapter: first.chapterIndex, start: first.start, end: first.end },
    ]);
    const done = pagesDone(chapters, spans, pages);
    expect(done.slice(0, 3)).toEqual([true, false, false]);
    expect(nextUntyped(done, 1)).toBe(2);
    expect(nextUntyped(done, 3)).toBe(3);
    expect(
      nextUntyped(
        pages.map(() => true),
        2,
      ),
    ).toBe(2);
  });
});

describe('percentOf', () => {
  it('shows a start as 1% and only a finished book as 100%', () => {
    expect([0, 0.004, 0.5, 0.999, 1].map(percentOf)).toEqual([0, 1, 50, 99, 100]);
  });
});
