import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bookExtensions, formatOf } from './book';
import { importEpub } from './epub';
import { bookOf, fixture, outline } from './fixtures';
import { importMobi } from './mobi';
import { makeMobi, type MobiRecipe } from './mobi-maker';
import { readBook } from './read-book';

const read = (recipe: MobiRecipe) => importMobi(makeMobi(recipe), 'made.mobi');
const made = (recipe: MobiRecipe) => bookOf(read(recipe));
const titles = (recipe: MobiRecipe) =>
  made(recipe).chapters.map(({ title, skipped }) => (skipped ? `(${title})` : title));

/** Long enough to be a chapter rather than a title page. */
const prose = '<p width="1em">It was the best of the times, and the worst of the times.</p>'.repeat(
  30,
);

describe('Kindle books', () => {
  it('reads AZW3', () => {
    expect(outline(bookOf(importMobi(fixture('alice-azw3.azw3'), 'a.azw3')))).toMatchSnapshot();
  });

  it('reads the older MOBI', () => {
    expect(outline(bookOf(importMobi(fixture('alice-mobi6.mobi'), 'a.mobi')))).toMatchSnapshot();
  });

  it('reads files made by Amazon’s own tool, which hold the book in both formats', () => {
    const bytes = fixture('kindlegen-two-formats.mobi');
    const newer = outline(bookOf(importMobi(bytes, 'k.mobi')));
    expect(newer).toMatchSnapshot();
    // Without the number of the newer part's record, only the older one is left.
    const older = bytes.slice();
    const pointer = older.findIndex((_, i) =>
      [0, 0, 0, 121, 0, 0, 0, 12].every((byte, n) => older[i + n] === byte),
    );
    older.fill(0xff, pointer + 8, pointer + 12);
    expect(outline(bookOf(importMobi(older, 'k.mobi')))).toEqual(newer);
  });

  it('gives AZW3 the same text as the EPUB it was made from', () => {
    const typed = (book: ReturnType<typeof bookOf>) =>
      book.chapters.filter((chapter) => !chapter.skipped);
    expect(typed(bookOf(importMobi(fixture('alice-azw3.azw3'), 'a.azw3')))).toEqual(
      typed(bookOf(importEpub(fixture('alice-epub3.epub'), 'a.epub'))),
    );
  });

  it('is recognized by its first bytes', async () => {
    const result = await readBook(fixture('alice-mobi6.mobi'), 'alice');
    expect(bookOf(result).title).toBe("Alice's Adventures in Wonderland");
  });
});

describe('file names', () => {
  // Folder scans, drops and Open With pick files in Rust; one it doesn't know would never arrive.
  it('match the ones the app looks for', () => {
    const rust = readFileSync(new URL('../../../src-tauri/src/files.rs', import.meta.url), 'utf8');
    const list = /BOOK_EXTENSIONS: .*?= &\[(.*?)\]/.exec(rust)?.[1] ?? '';
    expect([...list.matchAll(/"(\w+)"/g)].map((match) => match[1])).toEqual(bookExtensions);
  });

  it('say which books are Kindle books', () => {
    expect(['a.MOBI', 'b.azw3', 'c.azw', 'constructor'].map(formatOf)).toEqual([
      'mobi',
      'mobi',
      'mobi',
      undefined,
    ]);
  });
});

describe('older MOBI without a list of chapters', () => {
  const linked = (compression: 'none' | 'huffman'): MobiRecipe => ({
    encoding: 'windows-1252',
    compression,
    title: 'Café Stories',
    extra: [
      [100, 'Zoë Smith'],
      [100, 'A &amp; B'],
      [103, '<p>Two <b>short</b> tales.</p>'],
      [524, 'fr'],
    ],
    html: `<html><head><guide><reference type="toc" title="Contents" filepos=[@toc] /></guide></head><body>
<p align="center"><font size="7">Café Stories</font></p><mbp:pagebreak/>
[#toc]<p>In this book</p><p><a filepos=[@one]>The “First” Tale</a></p><p><a filepos=[@two]>Déjà vu</a></p>
<mbp:pagebreak/>[#one]<p><b>1</b></p>${prose}<p>He said—“naïve”<sup><a filepos=[@note]>1</a></sup> twice.</p>
<mbp:pagebreak/><p>[#two]<b>2</b></p>${prose}<p>The end of the <a filepos=[@note]>[2]</a>tale.</p>[#note]</body></html>`,
  });

  it('finds the chapters on its page of contents', () => {
    const book = made(linked('none'));
    expect(book).toMatchObject({
      title: 'Café Stories',
      author: 'Zoë Smith & A & B',
      description: 'Two short tales.',
      language: 'fr',
    });
    expect(book.chapters.map(({ title, skipped }) => [title, skipped])).toEqual([
      ['Front matter', true],
      ['Contents', true],
      ['The “First” Tale', false],
      ['Déjà vu', false],
    ]);
    // The links to notes are left out, as in an EPUB.
    expect(book.chapters[2]?.paragraphs.at(-1)).toBe('He said—“naïve” twice.');
    expect(book.chapters[3]?.paragraphs.at(-1)).toBe('The end of the tale.');
  });

  it('unpacks Huffman compression', () => {
    expect(made(linked('huffman'))).toEqual(made(linked('none')));
  });

  it('falls back to headings and to lines that open a page', () => {
    const page = (first: string) => `${first}${prose}`;
    const html = (pages: string[]) => `<html><body>${pages.join('<mbp:pagebreak/>')}</body></html>`;
    expect(titles({ html: html([page('<h2>One</h2>') + page('<h2>Two</h2>')]) })).toEqual([
      'One',
      'Two',
    ]);
    expect(
      titles({
        html: html([
          '<p>A Made Book</p><p>by Nobody</p>',
          page('<p><b>Prologue</b></p>'),
          page('<p>Chapter 1</p><p>The Storm</p>') + page('<p>Chapter 2</p>'),
          page(''),
        ]),
      }),
    ).toEqual(['(Front matter)', 'Prologue', 'Chapter 1: The Storm', 'Chapter 2']);
  });

  it('keeps a book with no chapters at all as one, named after the book', () => {
    const book = made({ html: `<html><body>${prose}</body></html>`, headerLength: 116 });
    expect(book.chapters).toHaveLength(1);
    expect(book.chapters[0]).toMatchObject({ title: 'A Made Book', skipped: false });
  });

  it('leaves out Project Gutenberg’s license around the book', () => {
    const [chapter, ...others] = made({
      html: `<html><body><p>The Project Gutenberg eBook of A Made Book</p><p>*** START OF THE PROJECT GUTENBERG EBOOK A MADE BOOK ***</p>${prose}<p>*** END OF THE PROJECT GUTENBERG EBOOK A MADE BOOK ***</p><p>Updated editions will replace the previous one.</p></body></html>`,
    }).chapters;
    expect(others).toEqual([]);
    expect(chapter?.paragraphs).toHaveLength(30);
  });

  it('closes the gap calibre leaves after a large first letter', () => {
    const { chapters } = made({
      html: `<html><body><p><font size="7"> “T </font>hey were <font size="7">I </font>know.</p>${prose}</body></html>`,
    });
    expect(chapters[0]?.paragraphs[0]).toBe('“They were I know.');
  });

  it('ignores the author and language calibre fills in when it knows neither', () => {
    const book = made({
      html: prose,
      extra: [
        [100, 'Unknown'],
        [524, 'und'],
      ],
    });
    expect([book.author, book.language]).toEqual(['', '']);
  });
});

describe('Kindle books that can’t be read', () => {
  it('says when a book is locked with DRM', () => {
    expect(read({ html: prose, encryption: 2 })).toEqual({ ok: false, problem: { kind: 'drm' } });
    const locked = new Uint8Array([0xea, ...new TextEncoder().encode('DRMION'), 0xee, 0, 0]);
    expect(importMobi(locked, 'new.azw')).toEqual({ ok: false, problem: { kind: 'drm' } });
  });

  it('says when a file is in one of Amazon’s other formats', () => {
    for (const start of ['CONT\u0002\0', 'TPZ0'])
      expect(importMobi(new TextEncoder().encode(start), 'other.azw')).toEqual({
        ok: false,
        problem: { kind: 'kindle-only' },
      });
  });

  it('says when there is nothing to type', () => {
    expect(read({ html: '<html><body><img recindex="00001"/></body></html>' })).toEqual({
      ok: false,
      problem: { kind: 'no-text' },
    });
  });

  it('calls a cut or garbled file damaged, without hanging', () => {
    const problem = (bytes: Uint8Array) => {
      const result = importMobi(bytes, 'broken.mobi');
      return result.ok ? 'read' : result.problem.kind;
    };
    expect(problem(new Uint8Array())).toBe('damaged');
    expect(problem(new TextEncoder().encode('<html>not a book</html>'))).toBe('damaged');
    for (const name of ['alice-mobi6.mobi', 'alice-azw3.azw3']) {
      const whole = fixture(name);
      expect(problem(whole.subarray(0, 3000))).toBe('damaged');
      expect(problem(whole.subarray(0, whole.length / 4))).toBe('damaged');
    }
  });
});
