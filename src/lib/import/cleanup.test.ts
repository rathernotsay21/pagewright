import { describe, expect, it } from 'vitest';
import { cleanBook, cleanParagraph, looksLikeMatter } from './cleanup';

describe('cleanParagraph', () => {
  it.each([
    ['soft hyphens and zero-width characters', 'in\u00advis\u200bi\u200dble\ufeff', 'invisible'],
    [
      'every kind of space becomes one plain space',
      'a\u00a0b\u2009c\u200ad\u202fe\u3000f\t g',
      'a b c d e f g',
    ],
    ['ligatures are expanded', 'ﬁne ﬂour, ﬀ ﬃ ﬄ', 'fine flour, ff ffi ffl'],
    ['the ellipsis becomes three periods', 'Wait…', 'Wait...'],
    ['control characters are removed', 'a\u0007b\u0000c', 'abc'],
    ['composed to NFC', 'Cafe\u0301', 'Café'],
    ['curly quotes and dashes stay', '“Yes”—she said ’tis', '“Yes”—she said ’tis'],
    ['lines are trimmed and empty ones dropped', '  one \n\n   two  ', 'one\ntwo'],
    ['Windows line endings', 'one\r\ntwo', 'one\ntwo'],
  ])('%s', (_, input, expected) => {
    expect(cleanParagraph(input)).toBe(expected);
  });
});

describe('cleanBook', () => {
  it('drops empty paragraphs and chapters with no text', () => {
    const book = cleanBook({
      title: ' Title\u00a0 ',
      author: 'A',
      language: '',
      description: '',
      cover: undefined,
      chapters: [
        { title: 'One', paragraphs: ['text', '  ', '\u200b'], skipped: false },
        { title: 'Empty', paragraphs: [' '], skipped: false },
      ],
    });
    expect(book.title).toBe('Title');
    expect(book.chapters).toEqual([{ title: 'One', paragraphs: ['text'], skipped: false }]);
  });
});

describe('looksLikeMatter', () => {
  it.each([
    'Contents',
    'Table of Contents',
    'Copyright',
    'Colophon',
    'Index',
    'Title Page',
    'The Full Project Gutenberg License',
  ])('%s is front or back matter', (title) => {
    expect(looksLikeMatter(title)).toBe(true);
  });
  it.each(['Chapter 1', 'Down the Rabbit-Hole', 'Indexing the Stars'])('%s is not', (title) => {
    expect(looksLikeMatter(title)).toBe(false);
  });
});

describe('Gutenberg ebooks', () => {
  const long = (word: string) => `${word} `.repeat(250).trim();
  const book = (chapters: { title: string; paragraphs: string[]; skipped?: boolean }[]) =>
    cleanBook({
      title: 'The Book',
      author: 'A',
      language: 'en',
      description: '',
      cover: undefined,
      chapters: chapters.map((chapter) => ({ skipped: false, ...chapter })),
    }).chapters;

  it('skips title pages before the first real chapter', () => {
    const chapters = book([
      {
        title: 'THE MILLENNIUM FULCRUM EDITION 3.0',
        paragraphs: ['THE MILLENNIUM FULCRUM EDITION 3.0'],
      },
      { title: 'Chapter I', paragraphs: [long('rabbit')] },
    ]);
    expect(chapters.map((chapter) => chapter.skipped)).toEqual([true, false]);
  });

  it('types a heading on a page of its own with the chapter after it', () => {
    const chapters = book([
      { title: 'I. A SCANDAL IN BOHEMIA', paragraphs: ['I. A SCANDAL IN BOHEMIA'] },
      { title: 'I.', paragraphs: [long('holmes')] },
      { title: 'PART TWO', paragraphs: ['PART TWO'] },
      { title: 'II. The Red-Headed League', paragraphs: [long('wilson')] },
    ]);
    expect(chapters.map((chapter) => chapter.title)).toEqual([
      'I. A SCANDAL IN BOHEMIA',
      'II. The Red-Headed League',
    ]);
    expect(chapters[1]?.paragraphs[0]).toBe('PART TWO');
  });

  it('leaves out notes Project Gutenberg and transcribers add', () => {
    const chapters = book([
      {
        title: 'Act V',
        paragraphs: [
          long('verona'),
          '[Exeunt.]',
          'Transcriber’s Notes',
          'Obvious typographical errors were corrected.',
          'New original cover art included with this eBook is granted to the public domain.',
        ],
      },
    ]);
    expect(chapters[0]?.paragraphs.at(-1)).toBe('[Exeunt.]');
  });

  it('names a story in one unnamed section after the book', () => {
    const chapters = book([
      { title: 'The Book', paragraphs: ['The Book'], skipped: true },
      { title: 'Section 2', paragraphs: [long('magi')] },
    ]);
    expect(chapters.at(-1)?.title).toBe('The Book');
  });
});
