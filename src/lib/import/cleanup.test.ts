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
    'DETAILED CONTENTS.',
    'TABLE DES MATIÈRES',
    'Inhaltsverzeichnis',
    'Índice',
    'Copyright',
    'Colophon',
    'Index',
    'Title Page',
    'The Full Project Gutenberg License',
  ])('%s is front or back matter', (title) => {
    expect(looksLikeMatter(title)).toBe(true);
  });
  it.each(['Chapter 1', 'Down the Rabbit-Hole', 'Indexing the Stars', 'Inhalt der Flasche 7'])(
    '%s is not',
    (title) => {
      expect(looksLikeMatter(title)).toBe(false);
    },
  );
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

  it('types a heading alone with what follows, however short, and past a contents list', () => {
    const chapters = book([
      { title: 'Sonnets', paragraphs: [long('beauty')] },
      { title: 'THE END', paragraphs: ['THE END'] },
      { title: 'HAMLET', paragraphs: ['HAMLET'] },
      { title: 'Contents', paragraphs: ['Contents', 'ACT I'], skipped: true },
      { title: 'Dramatis Personæ', paragraphs: ['Dramatis Personæ', 'HAMLET, Prince of Denmark'] },
      { title: 'ACT I', paragraphs: ['ACT I', long('ghost')] },
    ]);
    expect(chapters.map((chapter) => [chapter.title, chapter.paragraphs.length])).toEqual([
      ['Sonnets', 2],
      ['Contents', 2],
      ['HAMLET', 3],
      ['ACT I', 2],
    ]);
    expect(chapters[0]?.paragraphs.at(-1)).toBe('THE END');
  });

  it('keeps a short poem as a section of its own', () => {
    const chapters = book([
      { title: 'Song', paragraphs: ['Song', long('grass')] },
      { title: 'To You', paragraphs: ['To You', 'Stranger, why should you not speak to me?'] },
      { title: 'Shut Not Your Doors', paragraphs: ['Shut Not Your Doors', long('library')] },
      { title: 'Thou Reader', paragraphs: ['Thou Reader', 'Therefore for thee these chants.'] },
      { title: 'BOOK II', paragraphs: ['BOOK II', 'Starting from Paumanok'] },
      { title: '1', paragraphs: ['1', 'Starting from fish-shape Paumanok where I was born,'] },
    ]);
    expect(chapters.map((chapter) => chapter.title)).toEqual([
      'Song',
      'To You',
      'Shut Not Your Doors',
      'Thou Reader',
      '1',
    ]);
    expect(chapters.at(-1)?.paragraphs[0]).toBe('BOOK II');
  });

  it('skips a list of the chapters under a name of its own', () => {
    const chapters = book([
      {
        title: 'por Miguel de Cervantes Saavedra',
        paragraphs: [
          'por Miguel de Cervantes Saavedra',
          'Prólogo',
          'Que trata de la condición del famoso hidalgo',
          'De la primera salida que hizo',
          'De la graciosa manera que tuvo',
          'De lo que le sucedió',
        ],
      },
      { title: 'PRÓLOGO', paragraphs: [long('lector')] },
      {
        title: 'Capítulo primero. Que trata de la condición del famoso hidalgo',
        paragraphs: [long('lugar')],
      },
      { title: 'Capítulo II. De la primera salida que hizo', paragraphs: [long('salida')] },
      { title: 'Capítulo III. De la graciosa manera que tuvo', paragraphs: [long('venta')] },
      { title: 'Capítulo IV. De lo que le sucedió', paragraphs: [long('caballero')] },
    ]);
    expect(chapters.map((chapter) => chapter.skipped)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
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

  it("leaves out Project Gutenberg's notes about its other editions", () => {
    const several =
      'There are several editions of this ebook in the Project Gutenberg collection. Various characteristics of each ebook are listed to aid in selecting the preferred file.';
    const chapters = book([
      // A Christmas Carol: a heading, with a table below it.
      { title: several, paragraphs: [several, '46', '(Original First Edition Cover; 1843)'] },
      // Sherlock Holmes: a line of its own before the title page.
      {
        title: 'The Book',
        paragraphs: [
          'THERE IS AN ILLUSTRATED EDITION OF THIS TITLE WHICH MAY VIEWED AT EBOOK [ #48320 ]',
        ],
        skipped: true,
      },
      { title: 'Stave One', paragraphs: [long('marley'), 'There is an edition of this in calf.'] },
    ]);
    expect(chapters).toEqual([
      {
        title: 'Stave One',
        paragraphs: [long('marley'), 'There is an edition of this in calf.'],
        skipped: false,
      },
    ]);
  });

  it('names a story in one unnamed section after the book', () => {
    const chapters = book([
      { title: 'The Book', paragraphs: ['The Book'], skipped: true },
      { title: 'Section 2', paragraphs: [long('magi')] },
    ]);
    expect(chapters.at(-1)?.title).toBe('The Book');
    // No chapter list at all, as in Project Gutenberg's older Chinese books.
    const whole = book([
      { title: 'Front matter', paragraphs: ['Language: Chinese', long('西遊西遊')] },
    ]);
    expect(whole).toEqual([{ title: 'The Book', paragraphs: [long('西遊西遊')], skipped: false }]);
  });
});
