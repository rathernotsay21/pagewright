import { pageParagraphs, paginateTexts, type PageLength } from '../import/paginate';
import { samplePages } from '../sample';
import type { PageSource } from '../engine/page';
import type { StoredBook } from './types';

/** What is being typed: the built-in sample or a book from the shelf. */
export type Reading =
  { readonly kind: 'sample' } | { readonly kind: 'book'; readonly book: StoredBook };

export interface ReadingPage extends PageSource {
  readonly chapter: string;
  /** Where the page starts, so the same place can be found after the page length changes. */
  readonly chapterIndex: number;
  readonly start: number;
  readonly end: number;
}

export function readingTitle(reading: Reading): string {
  return reading.kind === 'sample' ? 'Sample' : reading.book.title;
}

export function readingPages(reading: Reading, length: PageLength): ReadingPage[] {
  if (reading.kind === 'sample') {
    return samplePages.map((page, index) => ({
      ...page,
      chapterIndex: 0,
      start: index,
      end: index + 1,
    }));
  }
  const { chapters } = reading.book;
  return paginateTexts(chapters, length).map((page) => {
    const chapter = chapters[page.chapter];
    const text = chapter?.text ?? '';
    return {
      paragraphs: pageParagraphs(text, page),
      chapter: chapter?.title ?? '',
      chapterIndex: page.chapter,
      start: page.start,
      end: page.end,
    };
  });
}

/** The page (1-based) in `pages` that holds the start of `from`, for keeping one's place. */
export function samePlace(
  pages: readonly Pick<ReadingPage, 'chapterIndex' | 'start'>[],
  from: Pick<ReadingPage, 'chapterIndex' | 'start'> | undefined,
): number {
  if (!from) return 1;
  let found = 0;
  pages.forEach((page, index) => {
    const before =
      page.chapterIndex < from.chapterIndex ||
      (page.chapterIndex === from.chapterIndex && page.start <= from.start);
    if (before) found = index;
  });
  return found + 1;
}
