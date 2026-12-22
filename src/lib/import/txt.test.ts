import { describe, expect, it } from 'vitest';
import { bookOf, fixture, outline } from './fixtures';
import { headingOf, importTxt, stripGutenberg, unwrap } from './txt';
import { decodeText } from './text';

describe('decodeText', () => {
  it('reads UTF-8, with or without a byte-order mark', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x63, 0x61, 0x66, 0xc3, 0xa9]))).toBe(
      'café',
    );
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xc3, 0xa9]))).toBe('café');
  });
  it('reads UTF-16 with a byte-order mark', () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00]))).toBe('hi');
    expect(decodeText(new Uint8Array([0xfe, 0xff, 0x00, 0x68, 0x00, 0x69]))).toBe('hi');
  });
  it('falls back to Windows-1252 when the bytes are not UTF-8', () => {
    expect(decodeText(new Uint8Array([0x93, 0x48, 0x69, 0x94, 0x97, 0xe9]))).toBe('“Hi”—é');
  });
});

describe('stripGutenberg', () => {
  it('keeps the text between the markers and reads the header', () => {
    const text =
      'Title: A Book\nAuthor: Someone\nLanguage: English\n*** START OF THE PROJECT GUTENBERG EBOOK A BOOK ***\nbody\n*** END OF THE PROJECT GUTENBERG EBOOK A BOOK ***\nlicense';
    expect(stripGutenberg(text)).toEqual({
      title: 'A Book',
      author: 'Someone',
      language: 'English',
      body: 'body',
    });
  });
  it('leaves other text alone', () => {
    expect(stripGutenberg('just text').body).toBe('just text');
  });
});

describe('unwrap', () => {
  const wrapped = [
    'It was the best of times, it was the worst of times, it was the age of',
    'wisdom, it was the age of foolishness, it was the epoch of belief, it',
    'was the epoch of incredulity.',
    '',
    '    Twinkle, twinkle, little bat!',
    '    How I wonder what you’re at!',
    '',
    'A short one.',
  ].join('\n');

  it('joins hard-wrapped lines and keeps verse line breaks', () => {
    expect(unwrap(wrapped)).toEqual([
      'It was the best of times, it was the worst of times, it was the age of wisdom, it was the age of foolishness, it was the epoch of belief, it was the epoch of incredulity.',
      'Twinkle, twinkle, little bat!\nHow I wonder what you’re at!',
      'A short one.',
    ]);
  });

  it('treats long unwrapped lines as paragraphs', () => {
    const line = 'word '.repeat(40).trim();
    expect(unwrap(`${line}\n${line}`)).toEqual([line, line]);
  });

  it('keeps every line break of a poem on its own', () => {
    const sonnet = [
      'Shall I compare thee to a summer’s day?',
      'Thou art more lovely and more temperate:',
      'Rough winds do shake the darling buds of May,',
      'And summer’s lease hath all too short a date;',
      'Sometime too hot the eye of heaven shines,',
      'And often is his gold complexion dimm’d;',
      'And every fair from fair sometime declines,',
      'By chance or nature’s changing course untrimm’d;',
    ].join('\n');
    expect(unwrap(sonnet)).toEqual([sonnet]);
  });

  it('keeps the lines of a list', () => {
    const steps = [
      'Soak the beans overnight.',
      'Bring them to the boil in fresh water with a bay leaf, then simmer for an hour.',
      'Salt at the end.',
      'Serve with bread.',
    ].join('\n');
    expect(unwrap(steps)).toEqual([steps]);
  });

  it('joins narrow wrapped columns', () => {
    const column = [
      'It was the best of times, it was the',
      'worst of times, it was the age of',
      'wisdom, it was the age of foolishness,',
      'it was the epoch of belief, it was the',
      'epoch of incredulity.',
    ];
    expect(unwrap(column.join('\n'))).toEqual([column.join(' ')]);
  });
});

describe('headingOf', () => {
  it.each([
    'CHAPTER I.',
    'Chapter 12',
    'BOOK ONE',
    'Part IV: The Return',
    'CHAPTER I. Down the Rabbit-Hole',
  ])('%s is a heading', (line) => {
    expect(headingOf(line)).toBe(line);
  });
  it.each([
    'Chapter and verse were quoted at length by the vicar.',
    'Partly cloudy',
    'The book ended.',
  ])('%s is not', (line) => {
    expect(headingOf(line)).toBeUndefined();
  });
});

describe('importTxt', () => {
  it('imports a Project Gutenberg text', () => {
    const book = bookOf(importTxt(fixture('alice-gutenberg.txt'), 'alice-gutenberg.txt'));
    expect(book.title).toBe('Alice’s Adventures in Wonderland'.replace('’', "'"));
    expect(book.author).toBe('Lewis Carroll');
    const body = book.chapters.filter((chapter) => !chapter.skipped);
    expect(body).toHaveLength(12);
    expect(body[0]?.title).toBe('CHAPTER I. Down the Rabbit-Hole');
    expect(body[0]?.paragraphs[0]).toMatch(/^CHAPTER I\.\s+Down the Rabbit-Hole$/);
    expect(body[0]?.paragraphs[1]).toMatch(/^Alice was beginning to get very tired/);
    expect(body.at(-1)?.paragraphs.slice(-2)).toEqual([
      expect.stringMatching(/happy summer days\.$/),
      'THE END',
    ]);
    expect(JSON.stringify(book)).not.toMatch(/PROJECT GUTENBERG|\r/);
    expect(outline(book)).toMatchSnapshot();
  });

  it('imports a hard-wrapped Windows-1252 text with verse', () => {
    const book = bookOf(
      importTxt(fixture('pride-and-prejudice-1252.txt'), 'pride-and-prejudice-1252.txt'),
    );
    expect(book.title).toBe('Pride and Prejudice');
    expect(book.chapters.map((chapter) => chapter.title)).toEqual([
      'Front matter',
      'Chapter 1',
      'Chapter 2',
    ]);
    const [, one, two] = book.chapters;
    expect(one?.paragraphs[0]).toBe('Chapter 1');
    expect(one?.paragraphs[3]).toBe(
      '“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?”',
    );
    expect(two?.paragraphs[1]).toContain('visit him—though');
    expect(two?.paragraphs[1]).toContain('café');
    expect(two?.paragraphs[2]).toBe(
      'Twinkle, twinkle, little bat!\nHow I wonder what you’re at!\nUp above the world you fly,\nLike a tea-tray in the sky.',
    );
    expect(outline(book)).toMatchSnapshot();
  });

  it('makes one chapter of text without headings', () => {
    const book = bookOf(
      importTxt(new TextEncoder().encode('One paragraph.\n\nAnother.'), 'notes.txt'),
    );
    expect(book.chapters).toEqual([
      { title: 'notes', paragraphs: ['One paragraph.', 'Another.'], skipped: false },
    ]);
  });

  it('refuses a file with no words', () => {
    expect(importTxt(new TextEncoder().encode('\n\n  12 34 \n'), 'x.txt')).toEqual({
      ok: false,
      problem: { kind: 'no-text' },
    });
  });

  it('takes a title and byline from a short opening, but never from prose', () => {
    const titled = bookOf(
      importTxt(
        new TextEncoder().encode(
          'THE TIME MACHINE\n\nby H. G. Wells\n\nCHAPTER I\n\nThe Time Traveller was expounding.',
        ),
        'time.txt',
      ),
    );
    expect([titled.title, titled.author]).toEqual(['The Time Machine', 'H. G. Wells']);
    const prose = bookOf(
      importTxt(
        new TextEncoder().encode(
          'It was a bright cold day in April, and the clocks were striking thirteen, as always.\n\nCHAPTER I\n\nText.',
        ),
        'diary.txt',
      ),
    );
    expect(prose.title).toBe('diary');
  });
});
