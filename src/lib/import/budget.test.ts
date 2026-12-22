import { deflateSync, strToU8, zipSync, type Zippable } from 'fflate';
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paginate } from './paginate';
import { fingerprint } from './fingerprint';
import { readBook } from './read-book';
import { fixture } from './fixtures';

/** Plain-looking prose from the Alice fixture's words, shuffled so it compresses like a real book. */
function prose(words: readonly string[], count: number, seed: number): string {
  let state = seed;
  const next = () => (state = (Math.imul(state, 1103515245) + 12345) >>> 0);
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const word = words[next() % words.length] ?? 'word';
    out.push(i % 14 === 13 ? `${word}.` : word);
  }
  return out.join(' ');
}

/** An EPUB of about `bytes` bytes: many chapter files of paragraphs, with a nav document. */
function bigEpub(bytes: number): Uint8Array {
  const words = new TextDecoder()
    .decode(fixture('alice-gutenberg.txt'))
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]+$/.test(word));
  const files: Zippable = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
  };
  const chapters: string[] = [];
  let size = 0;
  for (let n = 1; size < bytes; n += 1) {
    const paragraphs = Array.from(
      { length: 60 },
      (_, i) => `<p>${prose(words, 120, n * 1000 + i)}</p>`,
    ).join('\n');
    const xhtml = `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter ${String(n)}</title></head><body><h2>Chapter ${String(n)}</h2>${paragraphs}</body></html>`;
    const name = `chapter-${String(n)}.xhtml`;
    const data = strToU8(xhtml);
    files[`OEBPS/${name}`] = data;
    chapters.push(name);
    size += deflateSync(data).length + 100;
  }
  const manifest = chapters
    .map(
      (name, i) => `<item id="c${String(i)}" href="${name}" media-type="application/xhtml+xml"/>`,
    )
    .join('');
  const spine = chapters.map((_, i) => `<itemref idref="c${String(i)}"/>`).join('');
  const nav = chapters
    .map((name, i) => `<li><a href="${name}">Chapter ${String(i + 1)}</a></li>`)
    .join('');
  files['OEBPS/nav.xhtml'] = strToU8(
    `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${nav}</ol></nav></body></html>`,
  );
  files['OEBPS/content.opf'] = strToU8(
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">big</dc:identifier><dc:title>Big Book</dc:title><dc:creator>Test</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifest}</manifest><spine>${spine}</spine></package>`,
  );
  return zipSync(files);
}

describe('import budget', () => {
  it('imports a 3 MB EPUB in under 2 seconds', async () => {
    const epub = bigEpub(3 * 1024 * 1024);
    expect(epub.length).toBeGreaterThanOrEqual(3 * 1024 * 1024);
    // For timing the installed app: PAGEWRIGHT_BIG_EPUB=/tmp/big.epub npx vitest run budget
    const out = process.env['PAGEWRIGHT_BIG_EPUB'];
    if (out) writeFileSync(out, epub);

    const started = performance.now();
    const [, result] = await Promise.all([fingerprint(epub), readBook(epub, 'big.epub')]);
    const elapsed = performance.now() - started;

    if (!result.ok) throw new Error(result.problem.kind);
    const characters = result.book.chapters.reduce(
      (sum, chapter) => sum + chapter.paragraphs.reduce((n, p) => n + p.length, 0),
      0,
    );
    const paging = performance.now();
    const pages = paginate(result.book.chapters, 'standard');
    const pagingElapsed = performance.now() - paging;
    // eslint-disable-next-line no-console -- the timings are the useful output of this test.
    console.info(
      `3 MB EPUB: ${String(result.book.chapters.length)} chapters, ${(characters / 1e6).toFixed(1)}M characters, ${String(pages.length)} pages; import ${elapsed.toFixed(0)} ms, pagination ${pagingElapsed.toFixed(0)} ms`,
    );
    expect(elapsed).toBeLessThan(2000);
    expect(pagingElapsed).toBeLessThan(500);
  }, 60_000);
});
