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
    chapters: tidyChapters(
      book.chapters
        .map(cleanChapter)
        .filter((chapter) => !listsEditions(chapter))
        .map(withoutGutenbergNotes)
        .filter((chapter) => chapter.paragraphs.length > 0)
        .map((chapter) =>
          gutenbergNote(chapter) && !chapter.skipped ? { ...chapter, skipped: true } : chapter,
        ),
      cleanParagraph(book.title).replace(/\n/g, ' '),
    ),
  };
}

/** Lines Project Gutenberg adds to the books themselves. */
const gutenbergLine =
  /^(new original cover art included with this e-?book is granted to the public domain\.?|language: [a-z]+)$/i;

/**
 * "There are several editions of this ebook in the Project Gutenberg collection", "THERE IS AN
 * ILLUSTRATED EDITION OF THIS TITLE WHICH MAY VIEWED AT EBOOK [ #48320 ]".
 */
const otherEditions = /^there (?:are|is) [^.]{0,60}\beditions? of this (?:e-?book|title)\b/i;

/** The note as a heading, with a table of the editions below it that means nothing on its own. */
const listsEditions = (chapter: Chapter) =>
  otherEditions.test(chapter.title) && lengthOf(chapter) < real;

/** A transcriber's notes at the end of a chapter, added by whoever made the ebook. */
const transcriberHeading = /^transcriber[’']?s notes?:?$/i;

/** The lines around the book in Gutenberg's files, whose own notes lie outside them. */
const gutenbergStart = /^\*{3} ?start of (?:the|this) project gutenberg/i;
const gutenbergEnd = /^\*{3} ?end of (?:the|this) project gutenberg/i;

function withoutGutenbergNotes(chapter: Chapter): Chapter {
  const start = chapter.paragraphs.findIndex((paragraph) => gutenbergStart.test(paragraph)) + 1;
  const after = chapter.paragraphs.slice(start);
  const end = after.findIndex(
    (paragraph) => transcriberHeading.test(paragraph) || gutenbergEnd.test(paragraph),
  );
  const paragraphs = (end < 0 ? after : after.slice(0, end)).filter(
    (paragraph) => !gutenbergLine.test(paragraph) && !otherEditions.test(paragraph),
  );
  return paragraphs.length === chapter.paragraphs.length ? chapter : { ...chapter, paragraphs };
}

/** "Chapter 4", "IV.", "Letter 2", "FEDERALIST No. 10": a heading, not a title page. */
const numbered =
  /^(?:(?:chapter|book|part|sect(?:ion|\.)|letter|stave|act|scene)\s+)?(?:[ivxlc]+|\d+)\b[.:]?(?:\s|$)|\bno\.\s*\d+/i;

/** A chapter long enough to be a real one, not a heading on a page of its own. */
const real = 1000;
const lengthOf = (chapter: Chapter) =>
  chapter.paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0);
/** Letters and digits only, to compare a heading with a title. */
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const headingAlone = (chapter: Chapter) =>
  plain(chapter.paragraphs.join('')) === plain(chapter.title);
const ending = /^(the end|end|finis|fin|ende)\W*$/i;

/** A list of the book's own chapters near its start, under a name `matterTitle` doesn't know. */
function listsChapters(chapter: Chapter, titles: readonly string[]): boolean {
  const lines = chapter.paragraphs.flatMap((paragraph) => paragraph.split('\n')).map(plain);
  // The list can leave out the number: "Of the first sally" for "Chapter II. Of the first sally".
  const listed = lines.filter((line) =>
    titles.some((title) => title === line || (line.length >= 8 && title.endsWith(line))),
  );
  return lines.length >= 5 && listed.length > lines.length / 2;
}

/**
 * Ebooks often put a title page, or a part's name, in a file of its own, which would make a page
 * with one line to type. Title pages before the first real chapter are skipped; a heading on its
 * own later on is typed as the start of the chapter after it.
 */
function tidyChapters(found: readonly Chapter[], bookTitle: string): Chapter[] {
  const titles = found.map((chapter) => plain(chapter.title));
  const chapters = found.map((chapter, index) =>
    index < 10 && !chapter.skipped && listsChapters(chapter, titles)
      ? { ...chapter, skipped: true }
      : chapter,
  );
  const firstReal = chapters.findIndex((chapter) => !chapter.skipped && lengthOf(chapter) >= real);
  if (firstReal < 0) return chapters;
  const tidy = [...chapters];
  for (let index = tidy.length - 2; index >= 0; index -= 1) {
    const stub = tidy[index];
    let after = index + 1;
    // In a collected works, a play's name can be followed by its own table of contents.
    while (stub && headingAlone(stub) && tidy[after]?.skipped) after += 1;
    const next = tidy[after];
    if (!stub || !next || stub.skipped || next.skipped) continue;
    const before = tidy[index - 1];
    if (before && !before.skipped && index > firstReal && ending.test(stub.paragraphs.join(''))) {
      tidy.splice(index - 1, 2, {
        ...before,
        paragraphs: [...before.paragraphs, ...stub.paragraphs],
      });
      continue;
    }
    const division = /^(part|book|volume)\b/i.test(stub.title);
    // "Section II" and its name on a line below; not a short poem, which is a section of its own.
    const headingOnly =
      headingAlone(stub) ||
      (lengthOf(stub) < 200 && (division || (lengthOf(next) >= real && numbered.test(stub.title))));
    if (!headingOnly) continue;
    // Before the first real chapter, only a numbered heading joins; anything else is a title page.
    if (index < firstReal && !numbered.test(stub.title)) continue;
    tidy[after] = {
      ...next,
      title: division ? next.title : stub.title,
      paragraphs: [...stub.paragraphs, ...next.paragraphs],
    };
    tidy.splice(index, 1);
  }
  const start = tidy.findIndex((chapter) => !chapter.skipped && lengthOf(chapter) >= real);
  const titled = tidy.map((chapter, index) =>
    index < start && !chapter.skipped && lengthOf(chapter) < 400
      ? { ...chapter, skipped: true }
      : chapter,
  );
  // A short story in one unnamed section, or a book with no chapter list, is named after the book.
  const typed = titled.filter((chapter) => !chapter.skipped);
  return typed.length === 1 && /^(Section \d+|Front matter)$/.test(typed[0]?.title ?? '')
    ? titled.map((chapter) => (chapter.skipped ? chapter : { ...chapter, title: bookTitle }))
    : titled;
}

/** Project Gutenberg's own notes about the ebook (its editions, its etext preface). */
function gutenbergNote(chapter: Chapter): boolean {
  const opening = `${chapter.title}\n${chapter.paragraphs[0] ?? ''}`;
  return /project gutenberg/i.test(opening);
}

const matterTitle =
  /^(cover|title ?page|half ?title|copyright|(detailed )?contents|table of contents|table des mati[eè]res|inhalt(sverzeichnis)?(?=\W*$)|[ií]ndice|inhoud|toc|colophon|imprint|license|licen[cs]e|index|dedication|also by|about the (author|publisher)|the full project gutenberg(?:™|\(tm\))? license|uncopyright|endnotes|notes|footnotes|transcriber[’']?s notes?|(list of )?illustrations)\b/i;

/** Likely front or back matter, skipped by default. */
export function looksLikeMatter(title: string): boolean {
  return matterTitle.test(title.trim());
}
