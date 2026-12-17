import type { Chapter } from './book';

export type PageLength = 'short' | 'standard' | 'long';

/** Characters per page; standard is about one TypeLit page. */
export const pageTargets: Record<PageLength, number> = { short: 800, standard: 1400, long: 2500 };

/** Paragraphs are joined with this in a chapter's text; a single "\n" is a line break inside one. */
export const paragraphBreak = '\n\n';

/** A page is a range of one chapter's text, so progress can be kept as ranges that survive a new page length. */
export interface Page {
  readonly chapter: number;
  /** Offsets into `chapterText(chapter)`, end exclusive. */
  readonly start: number;
  readonly end: number;
}

export function chapterText(chapter: Chapter): string {
  return chapter.paragraphs.join(paragraphBreak);
}

/** The paragraphs a page shows; a page that starts or ends mid-paragraph shows part of it. */
export function pageParagraphs(text: string, page: Page): string[] {
  return text.slice(page.start, page.end).split(paragraphBreak).filter(Boolean);
}

const slack = 0.3;
// A sentence ends at . ! ? (or a closing quote or bracket after one) followed by a space.
const sentenceEnd = /[.!?]["'”’)\]]*(?=\s)/g;

/**
 * Splits one chapter's text into pages near `target` characters. A page ends at a paragraph break
 * within 30% of the target, else at the end of a sentence, else between words; it never splits a word.
 */
export function paginateText(text: string, target: number): { start: number; end: number }[] {
  const pages: { start: number; end: number }[] = [];
  let start = skipSpace(text, 0);
  while (start < text.length) {
    const end =
      text.length - start <= target * (1 + slack) ? text.length : findEnd(text, start, target);
    pages.push({ start, end: trimEnd(text, start, end) });
    start = skipSpace(text, end);
  }
  return pages;
}

function findEnd(text: string, start: number, target: number): number {
  const ideal = start + target;
  const low = start + Math.floor(target * (1 - slack));
  const high = Math.min(text.length, start + Math.ceil(target * (1 + slack)));
  const window = text.slice(low, high);

  const breaks = positions(window, /\n\n/g).map((p) => low + p);
  const atBreak = closest(breaks, ideal);
  if (atBreak !== undefined) return atBreak;

  const sentences = positions(window, sentenceEnd, true).map((p) => low + p);
  const atSentence = closest(sentences, ideal);
  if (atSentence !== undefined) return atSentence;

  const gaps = positions(window, /\s/g).map((p) => low + p);
  const atGap = closest(gaps, ideal);
  if (atGap !== undefined) return atGap;

  // One word longer than the whole window: end after it rather than inside it.
  const next = text.slice(high).search(/\s/);
  return next < 0 ? text.length : high + next;
}

function positions(text: string, pattern: RegExp, afterMatch = false): number[] {
  return [...text.matchAll(pattern)].map(
    (match) => match.index + (afterMatch ? match[0].length : 0),
  );
}

function closest(candidates: readonly number[], ideal: number): number | undefined {
  let best: number | undefined;
  for (const candidate of candidates) {
    if (best === undefined || Math.abs(candidate - ideal) < Math.abs(best - ideal))
      best = candidate;
  }
  return best;
}

function skipSpace(text: string, from: number): number {
  let index = from;
  while (index < text.length && /\s/.test(text.charAt(index))) index += 1;
  return index;
}

function trimEnd(text: string, start: number, end: number): number {
  let index = end;
  while (index > start && /\s/.test(text.charAt(index - 1))) index -= 1;
  return index;
}

/** A chapter as stored: its text (paragraphs joined by `paragraphBreak`) and whether it is skipped. */
export interface ChapterText {
  readonly text: string;
  readonly skipped: boolean;
}

/** Every page of a book, in reading order; skipped chapters are left out. */
export function paginateTexts(chapters: readonly ChapterText[], length: PageLength): Page[] {
  const target = pageTargets[length];
  return chapters.flatMap((chapter, index) =>
    chapter.skipped
      ? []
      : paginateText(chapter.text, target).map((range) => ({ chapter: index, ...range })),
  );
}

export function paginate(chapters: readonly Chapter[], length: PageLength): Page[] {
  return paginateTexts(
    chapters.map((chapter) => ({ text: chapterText(chapter), skipped: chapter.skipped })),
    length,
  );
}
