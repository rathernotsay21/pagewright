import { describe, expect, it } from 'vitest';
import { importEpub, resolvePath } from './epub';
import { bookOf, fixture, outline } from './fixtures';
import { parseXhtml } from './markup';
import { extractText } from './xhtml';

describe('resolvePath', () => {
  it.each([
    ['OPS/package.opf', 'chapter_001.xhtml', 'OPS/chapter_001.xhtml'],
    ['OEBPS/Text/ch1.xhtml', '../Images/cover.jpg', 'OEBPS/Images/cover.jpg'],
    ['content.opf', 'text/part%201.xhtml#start', 'text/part 1.xhtml'],
    ['a/b.opf', './c.xhtml', 'a/c.xhtml'],
  ])('%s + %s', (base, href, expected) => {
    expect(resolvePath(base, href)).toBe(expected);
  });
});

describe('extractText', () => {
  const html = (body: string) =>
    parseXhtml(
      `<html xmlns:epub="http://www.idpf.org/2007/ops"><head><title>T</title><style>p{}</style></head><body>${body}</body></html>`,
    );

  it('makes paragraphs from blocks and line breaks from <br>', () => {
    const file = extractText(
      html(
        '<p>One  two\n three.</p><div>Loose <em>text</em></div><blockquote><p>Twinkle,<br/>twinkle</p></blockquote><ul><li>Item</li></ul>',
      ),
      new Set(),
    );
    expect(file.paragraphs).toEqual(['One two three.', 'Loose text', 'Twinkle,\ntwinkle', 'Item']);
  });

  it('keeps headings as text to type, and remembers them as titles', () => {
    const file = extractText(html('<h2>Chapter One</h2><p>Text.</p>'), new Set());
    expect(file.paragraphs).toEqual(['Chapter One', 'Text.']);
    expect(file.headings).toEqual([{ at: 0, text: 'Chapter One' }]);
  });

  it('drops notes, page numbers, images and hidden text', () => {
    const file = extractText(
      html(
        '<p>Word<a epub:type="noteref" href="#n1">1</a> and<sup><a href="notes.xhtml#n2">[2]</a></sup> more<span class="pagenum">[Pg 7]</span>.</p>' +
          '<span epub:type="pagebreak" title="8">8</span><figure><img src="x.jpg"/><figcaption>Caption</figcaption></figure>' +
          '<aside epub:type="footnote" id="n1">A note.</aside><p hidden="">Hidden</p><p style="display: none">Gone</p><script>x()</script>' +
          '<section class="pg-boilerplate">The Project Gutenberg eBook</section><p>Last.</p>',
      ),
      new Set(),
    );
    expect(file.paragraphs).toEqual(['Word and more.', 'Last.']);
  });

  it('marks table-of-contents anchors, even inside headings', () => {
    const file = extractText(
      html('<p>Before.</p><h2><a id="ch1"></a>One</h2><p>A.</p><div id="ch2"><p>B.</p></div>'),
      new Set(['ch1', 'ch2']),
    );
    expect(file.paragraphs).toEqual(['Before.', 'One', 'A.', 'B.']);
    expect([...file.marks]).toEqual([
      ['ch1', 1],
      ['ch2', 3],
    ]);
  });

  it('reads HTML entities a strict XML parser would reject', () => {
    expect(
      extractText(html('<p>caf&eacute;&nbsp;au&nbsp;lait &mdash; yes</p>'), new Set()).paragraphs,
    ).toEqual(['café au lait — yes']);
  });
});

describe('importEpub', () => {
  it('imports an EPUB 3 with a nav document and a cover', () => {
    const book = bookOf(importEpub(fixture('alice-epub3.epub'), 'alice.epub'));
    expect(book.title).toBe("Alice's Adventures in Wonderland");
    expect(book.author).toBe('Lewis Carroll');
    expect(book.cover?.mediaType).toBe('image/jpeg');
    const body = book.chapters.filter((chapter) => !chapter.skipped);
    expect(body.map((chapter) => chapter.title)).toEqual([
      'Down The Rabbit-Hole',
      'The Pool Of Tears',
      'A Caucus-Race And A Long Tale',
      'The Rabbit Sends In A Little Bill',
      'Advice From A Caterpillar',
      'Pig And Pepper',
      'A Mad Tea-Party',
      "The Queen's Croquet Ground",
      'Who Stole The Tarts?',
      "Alice's Evidence",
    ]);
    expect(body[0]?.paragraphs[0]).toBe('Down The Rabbit-Hole');
    expect(body[0]?.paragraphs[1]).toMatch(
      /^Alice was beginning to get very tired of sitting by her sister/,
    );
    expect(outline(book)).toMatchSnapshot();
  });

  it('imports a Gutenberg-style EPUB 2: NCX only, several chapters per file, boilerplate', () => {
    const book = bookOf(importEpub(fixture('alice-epub2-ncx.epub'), 'pg11.epub'));
    expect(book.description).toBe('A young girl falls down a rabbit hole into a fantasy world.');
    expect(book.language).toBe('en');
    const body = book.chapters.filter((chapter) => !chapter.skipped);
    expect(body.map((chapter) => chapter.title)).toEqual([
      'CHAPTER I. Down the Rabbit-Hole',
      'CHAPTER II. The Pool of Tears',
      'CHAPTER III. A Caucus-Race and a Long Tale',
      'CHAPTER IV. The Rabbit Sends in a Little Bill',
      'CHAPTER V. Advice from a Caterpillar',
      'CHAPTER VI. Pig and Pepper',
      'CHAPTER VII. A Mad Tea-Party',
      "CHAPTER VIII. The Queen's Croquet-Ground",
      'CHAPTER IX. Who Stole the Tarts?',
      "CHAPTER X. Alice's Evidence",
    ]);
    expect(book.chapters.find((chapter) => chapter.title === 'Contents')?.skipped).toBe(true);
    expect(body[0]?.paragraphs[0]).toMatch(/^CHAPTER I\./);
    expect(body[0]?.paragraphs[1]).toMatch(/^Alice was beginning/);
    expect(body.at(-1)?.paragraphs.at(-1)).toBe('THE END');
    const text = JSON.stringify(book.chapters);
    expect(text).not.toMatch(/Project Gutenberg|\[Pg \d+\]/);
    expect(outline(book)).toMatchSnapshot();
  });

  it('explains a DRM-locked book instead of importing it', () => {
    expect(importEpub(fixture('drm-locked.epub'), 'locked.epub')).toEqual({
      ok: false,
      problem: { kind: 'drm' },
    });
  });

  it('calls a file that is not an EPUB damaged', () => {
    expect(importEpub(new TextEncoder().encode('not a zip'), 'x.epub')).toEqual({
      ok: false,
      problem: { kind: 'damaged', detail: 'not-zip' },
    });
  });
});
