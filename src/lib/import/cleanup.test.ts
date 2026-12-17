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
