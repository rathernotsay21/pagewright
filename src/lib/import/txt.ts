import { imported, refused, titleFromFileName, type Chapter, type ImportResult } from './book';
import { cleanBook, looksLikeMatter } from './cleanup';
import { decodeText, normalizeLines } from './text';

interface Header {
  readonly title: string | undefined;
  readonly author: string | undefined;
  readonly language: string | undefined;
  readonly body: string;
}

/** Keeps only the book between Project Gutenberg's "*** START OF" and "*** END OF" lines. */
export function stripGutenberg(text: string): Header {
  const lines = text.split('\n');
  const startLine = lines.findIndex((line) =>
    /^\s*\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG/i.test(line),
  );
  const endLine = lines.findIndex((line) =>
    /^\s*\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i.test(line),
  );
  if (startLine < 0)
    return { title: undefined, author: undefined, language: undefined, body: text };
  const header = lines.slice(0, startLine);
  const field = (name: string) =>
    header
      .find((line) => line.toLowerCase().startsWith(`${name.toLowerCase()}:`))
      ?.slice(name.length + 1)
      .trim();
  return {
    title: field('Title'),
    author: field('Author'),
    language: field('Language'),
    body: withoutClosingLine(
      lines.slice(startLine + 1, endLine > startLine ? endLine : undefined),
    ).join('\n'),
  };
}

/** Older files repeat "End of Project Gutenberg's …" just before the end marker. */
function withoutClosingLine(lines: readonly string[]): readonly string[] {
  let last = lines.length - 1;
  while (last >= 0 && !lines[last]?.trim()) last -= 1;
  return /^\s*end of (the |this )?project gutenberg/i.test(lines[last] ?? '')
    ? lines.slice(0, last)
    : lines;
}

/** The usual line length of a hard-wrapped file (90th percentile), or Infinity if lines are paragraphs. */
function wrapWidth(lines: readonly string[]): number {
  const lengths = lines.map((line) => line.trimEnd().length).filter((length) => length > 0);
  if (!lengths.length) return Infinity;
  const sorted = [...lengths].sort((a, b) => a - b);
  const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
  return p90 > 120 ? Infinity : p90;
}

/** How many of a block's lines end early: a wrapped line ends only where the next word won't fit. */
function earlyBreaks(block: readonly string[], width: number): number {
  return block.slice(1).filter((line, index) => {
    const [nextWord = ''] = line.trimStart().split(/\s/, 1);
    return (block[index] ?? '').trimEnd().length + 1 + nextWord.length <= width;
  }).length;
}

/** Lines narrower than this are more likely verse than wrapped prose. */
const proseWidth = 55;

/** Whether the line breaks are the writer's own (a poem, lyrics, a list) rather than wrapping. */
function brokenByHand(blocks: readonly (readonly string[])[], width: number): boolean {
  const breaks = blocks.reduce((sum, block) => sum + block.length - 1, 0);
  const early = blocks.reduce((sum, block) => sum + earlyBreaks(block, width), 0);
  return breaks > 0 && early / breaks > (width < proseWidth ? 0.3 : 0.6);
}

const indentOf = (line: string) => line.length - line.trimStart().length;

/**
 * Turns hard-wrapped text into paragraphs. Blank lines separate paragraphs; single line breaks
 * become spaces, except in verse: runs of short, similarly indented lines keep their breaks,
 * and so does a text whose breaks are all its writer's own.
 */
export function unwrap(text: string): string[] {
  const lines = text.split('\n');
  const width = wrapWidth(lines);
  const blocks: string[][] = [];
  let block: string[] = [];
  for (const line of lines) {
    if (line.trim()) block.push(line);
    else if (block.length) {
      blocks.push(block);
      block = [];
    }
  }
  if (block.length) blocks.push(block);

  if (width === Infinity) return blocks.flat().map((line) => line.trim());

  const byHand = brokenByHand(blocks, width);
  return blocks.map((lines) => {
    const body = lines.slice(0, -1);
    // Prose beside a lot of verse still shows as wrapped: line after line, none ends early.
    const wrapped = width >= proseWidth && body.length >= 3 && earlyBreaks(lines, width) === 0;
    const verse =
      (byHand && !wrapped) ||
      (lines.length > 1 &&
        body.every((line) => line.trimEnd().length < width * 0.75) &&
        Math.max(...lines.map(indentOf)) - Math.min(...lines.map(indentOf)) <= 4);
    return verse
      ? lines.map((line) => line.trim()).join('\n')
      : lines.map((line) => line.trim()).join(' ');
  });
}

const romanOrArabic = String.raw`(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|the (?:first|last))`;
const headingPattern = new RegExp(
  String.raw`^(?:chapter|book|part)\s+${romanOrArabic}\b[.:]?(.*)$`,
  'i',
);

/** A short one-line paragraph like "CHAPTER IV." or "Chapter 4: The Rabbit Sends in a Little Bill". */
export function headingOf(paragraph: string): string | undefined {
  if (paragraph.includes('\n') || paragraph.length > 80) return undefined;
  return headingPattern.test(paragraph.trim()) ? paragraph.trim() : undefined;
}

/** A line short and plain enough to be a chapter's name. */
export const subtitleLike = (paragraph: string) =>
  !paragraph.includes('\n') &&
  paragraph.length <= 70 &&
  !/[.!?,;:]["'”’]?$/.test(paragraph) &&
  !headingOf(paragraph);

/** The chapter that starts at a paragraph, if it's a heading: its title, and the paragraphs that make it. */
export function chapterAt(
  paragraphs: readonly string[],
  index: number,
): { readonly title: string; readonly length: number } | undefined {
  const [first = '', second, ...rest] = (paragraphs[index] ?? '').split('\n');
  const heading = headingOf(first);
  if (heading === undefined || rest.length || (second !== undefined && !subtitleLike(second)))
    return undefined;
  const title = heading.replace(/[.:]\s*$/, '');
  const next = paragraphs[index + 1];
  // "CHAPTER I." with its name on the next line, or in the next paragraph.
  if (!/^(?:chapter|book|part)\s+\S+[.:]?$/i.test(heading)) return { title, length: 1 };
  if (second !== undefined) return { title: `${title}: ${second}`, length: 1 };
  return next !== undefined && subtitleLike(next)
    ? { title: `${title}: ${next}`, length: 2 }
    : { title, length: 1 };
}

/** Splits paragraphs at chapter headings; text before the first heading is front matter. */
export function splitChapters(paragraphs: readonly string[], bookTitle: string): Chapter[] {
  const chapters: { title: string; paragraphs: string[]; skipped: boolean }[] = [];
  let current: { title: string; paragraphs: string[]; skipped: boolean } = {
    title: 'Front matter',
    paragraphs: [],
    skipped: true,
  };
  for (let index = 0; index < paragraphs.length; index += 1) {
    const chapter = chapterAt(paragraphs, index);
    if (!chapter) {
      current.paragraphs.push(paragraphs[index] ?? '');
      continue;
    }
    if (current.paragraphs.length || current.title !== 'Front matter') chapters.push(current);
    // The heading starts the chapter and is typed as it stands in the book.
    current = {
      title: chapter.title,
      paragraphs: paragraphs.slice(index, index + chapter.length),
      skipped: looksLikeMatter(chapter.title),
    };
    index += chapter.length - 1;
  }
  chapters.push(current);

  const withText = chapters.filter((chapter) => chapter.paragraphs.length > 0);
  const body = withText.filter((chapter) => chapter.title !== 'Front matter');
  if (!body.length) {
    // No headings found: the whole text is one chapter.
    return [{ title: bookTitle, paragraphs: [...paragraphs], skipped: false }];
  }
  return withText;
}

/** "PRIDE AND PREJUDICE" reads better on a cover as "Pride and Prejudice". */
function unshout(line: string): string {
  if (line !== line.toUpperCase()) return line;
  const small = new Set([
    'a',
    'an',
    'and',
    'as',
    'at',
    'by',
    'for',
    'in',
    'of',
    'on',
    'or',
    'the',
    'to',
  ]);
  return line
    .toLowerCase()
    .split(' ')
    .map((word, index) =>
      index > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

/**
 * A plain text book without a Gutenberg header often opens with its title, and maybe "by" its author,
 * before the first chapter. Only a short opening of short lines counts, so prose is never taken for a title.
 */
function openingTitle(paragraphs: readonly string[]): { title?: string; author?: string } {
  const first = paragraphs.findIndex((paragraph) => headingOf(paragraph) !== undefined);
  const lines = paragraphs.slice(0, first === -1 ? 0 : first).flatMap((p) => p.split('\n'));
  if (lines.length === 0 || lines.length > 4 || lines.some((line) => line.length > 70)) return {};
  const [title] = lines;
  const byline = lines.slice(1).find((line) => /^by\s+\S/i.test(line));
  return {
    ...(title && !/^by\s/i.test(title) && /\p{L}/u.test(title)
      ? { title: unshout(title.trim()) }
      : {}),
    ...(byline ? { author: unshout(byline.replace(/^by\s+/i, '').trim()) } : {}),
  };
}

export function importTxt(bytes: Uint8Array, fileName: string): ImportResult {
  const { title, author, language, body } = stripGutenberg(normalizeLines(decodeText(bytes)));
  const paragraphs = unwrap(body);
  if (!paragraphs.some((paragraph) => /\p{L}/u.test(paragraph)))
    return refused({ kind: 'no-text' });
  const opening = title === undefined ? openingTitle(paragraphs) : {};
  const bookTitle = title ?? opening.title ?? titleFromFileName(fileName);
  const book = cleanBook({
    title: bookTitle,
    author: author ?? opening.author ?? '',
    language: language ?? '',
    description: '',
    cover: undefined,
    chapters: splitChapters(paragraphs, bookTitle),
  });
  return book.chapters.length ? imported(book) : refused({ kind: 'no-text' });
}
