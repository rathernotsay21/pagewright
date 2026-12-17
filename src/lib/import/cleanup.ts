import type { Book, Chapter } from './book';

const ligatures: Record<string, string> = {
  ﬀ: 'ff',
  ﬁ: 'fi',
  ﬂ: 'fl',
  ﬃ: 'ffi',
  ﬄ: 'ffl',
  ﬅ: 'st',
  ﬆ: 'st',
  '…': '...',
};

// Soft hyphen, zero-width characters, the byte-order mark and every control character but the line break.
// eslint-disable-next-line no-control-regex -- removing control characters is the point.
const invisible = /[\u00ad\u200b-\u200d\u2060\ufeff\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;
// Tabs and every kind of space: no-break, en/em, thin, hair, narrow no-break, ideographic.
const spaces = /[\t\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]+/g;
const ligature = /[ﬀ-ﬆ…]/g;

/** One paragraph made typable: NFC, no invisible characters, plain spaces, no empty lines. */
export function cleanParagraph(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(invisible, '')
    .replace(ligature, (match) => ligatures[match] ?? match)
    .replace(spaces, ' ')
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function cleanChapter(chapter: Chapter): Chapter {
  return {
    ...chapter,
    title: cleanParagraph(chapter.title).replace(/\n/g, ' '),
    paragraphs: chapter.paragraphs.map(cleanParagraph).filter(Boolean),
  };
}

/** Cleans every chapter and drops the ones left with no text. */
export function cleanBook(book: Book): Book {
  return {
    ...book,
    title: cleanParagraph(book.title).replace(/\n/g, ' '),
    author: cleanParagraph(book.author).replace(/\n/g, ' '),
    description: cleanParagraph(book.description).replace(/\n/g, ' '),
    chapters: book.chapters.map(cleanChapter).filter((chapter) => chapter.paragraphs.length > 0),
  };
}

const matterTitle =
  /^(cover|title ?page|half ?title|copyright|contents|table of contents|toc|colophon|imprint|license|licen[cs]e|index|dedication|also by|about the (author|publisher)|the full project gutenberg license|uncopyright|endnotes|notes|footnotes)\b/i;

/** Likely front or back matter, skipped by default. */
export function looksLikeMatter(title: string): boolean {
  return matterTitle.test(title.trim());
}
