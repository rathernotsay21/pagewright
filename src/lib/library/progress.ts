import type { ChapterText } from '../import/paginate';
import type { PageTyped } from './types';

/** A stretch of one chapter's text, end exclusive. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

type Typed = Pick<PageTyped, 'chapter' | 'start' | 'end'>;

/**
 * What has been typed in each chapter, as sorted, merged spans. Pages from different page lengths
 * overlap or leave a space between them; a gap of only whitespace counts as typed.
 */
export function typedSpans(chapters: readonly ChapterText[], typed: readonly Typed[]): Span[][] {
  return chapters.map((chapter, index) => {
    const own = typed
      .filter((page) => page.chapter === index && page.end > page.start)
      .map((page) => ({
        start: Math.max(0, page.start),
        end: Math.min(chapter.text.length, page.end),
      }))
      .sort((a, b) => a.start - b.start);
    const merged: { start: number; end: number }[] = [];
    for (const span of own) {
      const last = merged.at(-1);
      if (
        last &&
        (span.start <= last.end || chapter.text.slice(last.end, span.start).trim() === '')
      ) {
        last.end = Math.max(last.end, span.end);
      } else merged.push({ ...span });
    }
    return merged;
  });
}

/** True when every non-space character between `start` and `end` has been typed. */
export function isTyped(text: string, spans: readonly Span[], start: number, end: number): boolean {
  let first = start;
  let last = end;
  while (first < last && /\s/.test(text.charAt(first))) first += 1;
  while (last > first && /\s/.test(text.charAt(last - 1))) last -= 1;
  if (first >= last) return true;
  return spans.some((span) => span.start <= first && span.end >= last);
}

export interface ChapterProgress {
  /** Characters typed and in all; both 0 for a skipped chapter. */
  readonly typed: number;
  readonly total: number;
  readonly done: boolean;
}

export interface BookProgress {
  /** Share of the book's unskipped text typed, 0 to 1. */
  readonly fraction: number;
  readonly chapters: readonly ChapterProgress[];
}

export function bookProgress(
  chapters: readonly ChapterText[],
  spans: readonly Span[][],
): BookProgress {
  const perChapter = chapters.map((chapter, index): ChapterProgress => {
    if (chapter.skipped) return { typed: 0, total: 0, done: false };
    const own = spans[index] ?? [];
    const total = chapter.text.length;
    const done = isTyped(chapter.text, own, 0, total);
    const typed = done
      ? total
      : Math.min(
          total,
          own.reduce((sum, s) => sum + s.end - s.start, 0),
        );
    return { typed, total, done };
  });
  const total = perChapter.reduce((sum, chapter) => sum + chapter.total, 0);
  const typed = perChapter.reduce((sum, chapter) => sum + chapter.typed, 0);
  return { fraction: total === 0 ? 0 : typed / total, chapters: perChapter };
}

/** Speed and accuracy over many pages, each page weighted by its typing time. */
export function averageOf(
  pages: readonly Pick<PageTyped, 'wpm' | 'accuracy' | 'activeMs'>[],
): { wpm: number; accuracy: number } | undefined {
  const time = pages.reduce((sum, page) => sum + page.activeMs, 0);
  if (pages.length === 0 || time <= 0) return undefined;
  return {
    wpm: pages.reduce((sum, page) => sum + page.wpm * page.activeMs, 0) / time,
    accuracy: pages.reduce((sum, page) => sum + page.accuracy * page.activeMs, 0) / time,
  };
}

/** Whether each page has been typed, page by page. */
export function pagesDone(
  chapters: readonly ChapterText[],
  spans: readonly Span[][],
  pages: readonly { readonly chapterIndex: number; readonly start: number; readonly end: number }[],
): boolean[] {
  return pages.map((page) =>
    isTyped(
      chapters[page.chapterIndex]?.text ?? '',
      spans[page.chapterIndex] ?? [],
      page.start,
      page.end,
    ),
  );
}

/** The first page (1-based) at or after `from` that isn't typed yet, else `from` itself. */
export function nextUntyped(done: readonly boolean[], from: number): number {
  const index = done.findIndex((typed, at) => at >= from - 1 && !typed);
  return index === -1 ? from : index + 1;
}

/** A whole percent for display: never 0 once something is typed, never 100 until all of it is. */
export function percentOf(fraction: number): number {
  if (fraction <= 0) return 0;
  return Math.min(fraction >= 1 ? 100 : 99, Math.max(1, Math.floor(fraction * 100)));
}
