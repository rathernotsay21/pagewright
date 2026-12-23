import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createMemoryPlatform } from '../platform/memory';
import type { Outcome, Platform, WebProblem } from '../platform/types';
import {
  bookOf,
  coverUrl,
  downloadUrl,
  gutenbergCatalog,
  gutenbergQuery,
  requestGapMs,
  searchUrl,
} from './catalog';
import { parseOpds } from './opds';

const fixture = (name: string) =>
  readFileSync(new URL(`../../../tests/fixtures/gutenberg/${name}.xml`, import.meta.url), 'utf8');

describe('OPDS feeds', () => {
  it('reads entries and the next page', () => {
    const feed = parseOpds(fixture('search-alice'));
    expect(feed?.entries.length).toBeGreaterThan(20);
    expect(feed?.next).toBe('/ebooks/search.opds/?query=alice&sort_order=downloads&start_index=26');
  });

  it('gives nothing for anything else', () => {
    expect(parseOpds('<html><body>Down for maintenance</body></html>')).toBeUndefined();
  });
});

describe('Project Gutenberg', () => {
  const booksIn = (name: string) =>
    (parseOpds(fixture(name))?.entries ?? []).map(bookOf).filter((book) => book !== undefined);

  it('keeps books and leaves out the author and subject lists', () => {
    const books = booksIn('search-alice');
    // 25 results, two of them audiobooks.
    expect(books).toHaveLength(23);
    expect(books[0]).toEqual({
      id: '11',
      title: "Alice's Adventures in Wonderland",
      author: 'Lewis Carroll',
      pageUrl: 'https://www.gutenberg.org/ebooks/11',
    });
  });

  it('leaves out audiobooks, which have no text', () => {
    const books = booksIn('search-pride');
    const ids = books.map((book) => book.id);
    expect(ids).toContain('1342');
    expect(ids).not.toContain('26301');
    expect(ids).not.toContain('20686');
  });

  it('shows no author where Gutenberg gives a download count', () => {
    const book = bookOf({
      id: 'https://www.gutenberg.org/ebooks/99.opds',
      title: 'Anonymous Verse',
      content: '1,214 downloads',
      links: [],
    });
    expect(book?.author).toBe('');
  });

  it('narrows words to titles, authors and a language', () => {
    expect(gutenbergQuery({ text: 'alice  wonderland', field: 'title', language: '' })).toBe(
      't.alice t.wonderland',
    );
    expect(gutenbergQuery({ text: 'carroll', field: 'author', language: 'fr' })).toBe(
      'a.carroll l.fr',
    );
    expect(gutenbergQuery({ text: 'a.x t.alice', field: 'any', language: '' })).toBe('x alice');
    expect(searchUrl({ text: 'alice', field: 'any', language: 'fr' })).toBe(
      'https://www.gutenberg.org/ebooks/search.opds/?query=alice%20l.fr&sort_order=downloads',
    );
  });

  it('builds cover and download addresses', () => {
    const book = { id: '11', title: '', author: '', pageUrl: '' };
    expect(coverUrl(book)).toBe('https://www.gutenberg.org/cache/epub/11/pg11.cover.small.jpg');
    expect(downloadUrl(book)).toBe('https://www.gutenberg.org/ebooks/11.epub.noimages');
  });
});

/** A memory platform whose web answers come from `answer`, with every request logged. */
function webPlatform(answer: (url: string) => Outcome<Uint8Array, WebProblem>) {
  const fetched: string[] = [];
  const platform: Platform = {
    ...createMemoryPlatform({ os: 'linux' }),
    fetchFromWeb: (url) => {
      fetched.push(url);
      return Promise.resolve(answer(url));
    },
  };
  return { platform, fetched };
}

const feed = (name: string): Outcome<Uint8Array, WebProblem> => ({
  ok: true,
  value: new TextEncoder().encode(fixture(name)),
});

describe('the catalog', () => {
  it('pages through results, keeping only addresses on Gutenberg', async () => {
    const { platform, fetched } = webPlatform((url) =>
      feed(url.includes('start_index') ? 'search-alice-26' : 'search-alice'),
    );
    const catalog = gutenbergCatalog(platform, () => Promise.resolve());
    const first = await catalog.search({ text: 'alice', field: 'any', language: '' });
    if (!first.ok) throw new Error(first.error.message);
    expect(first.value.next).toBe(
      'https://www.gutenberg.org/ebooks/search.opds/?query=alice&sort_order=downloads&start_index=26',
    );
    const second = await catalog.more(first.value.next ?? '');
    expect(second.ok && second.value.books[0]?.title).toBe('Heidi');
    const elsewhere = await catalog.more('https://example.com/feed');
    expect(elsewhere.ok).toBe(false);
    expect(fetched).toHaveLength(2);
  });

  it('answers a repeated search from its cache', async () => {
    const { platform, fetched } = webPlatform(() => feed('search-alice'));
    const catalog = gutenbergCatalog(platform, () => Promise.resolve());
    await catalog.search({ text: 'alice', field: 'any', language: '' });
    await catalog.search({ text: 'alice', field: 'any', language: '' });
    expect(fetched).toHaveLength(1);
  });

  it('says so when the answer is not a feed, and asks again next time', async () => {
    let answer: Outcome<Uint8Array, WebProblem> = {
      ok: true,
      value: new TextEncoder().encode('<html><body>Down for maintenance</body></html>'),
    };
    const { platform, fetched } = webPlatform(() => answer);
    const catalog = gutenbergCatalog(platform, () => Promise.resolve());
    const search = { text: 'alice', field: 'any', language: '' } as const;
    expect(await catalog.search(search)).toMatchObject({ ok: false, error: { kind: 'failed' } });
    answer = feed('search-alice');
    expect((await catalog.search(search)).ok).toBe(true);
    expect(fetched).toHaveLength(2);
  });

  it('spaces its requests out', async () => {
    const { platform } = webPlatform(() => feed('search-alice'));
    let clock = 0;
    const waits: number[] = [];
    const catalog = gutenbergCatalog(
      platform,
      (ms) => {
        waits.push(ms);
        clock += ms;
        return Promise.resolve();
      },
      () => clock,
    );
    await Promise.all([
      catalog.search({ text: 'one', field: 'any', language: '' }),
      catalog.search({ text: 'two', field: 'any', language: '' }),
      catalog.search({ text: 'three', field: 'any', language: '' }),
    ]);
    expect(waits).toEqual([requestGapMs, requestGapMs]);
  });

  it('remembers a missing cover instead of asking again', async () => {
    const { platform, fetched } = webPlatform(() => ({
      ok: false,
      error: { kind: 'missing', message: '404' },
    }));
    const catalog = gutenbergCatalog(platform, () => Promise.resolve());
    const book = { id: '5', title: 'T', author: '', pageUrl: '' };
    expect(await catalog.cover(book)).toBeUndefined();
    expect(await catalog.cover(book)).toBeUndefined();
    expect(fetched).toHaveLength(1);
  });

  it('keeps a cover it fetched', async () => {
    const picture = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    const { platform, fetched } = webPlatform(() => ({ ok: true, value: picture }));
    const catalog = gutenbergCatalog(platform, () => Promise.resolve());
    const book = { id: '6', title: 'T', author: '', pageUrl: '' };
    expect(await catalog.cover(book)).toEqual(picture);
    expect(await catalog.cover(book)).toEqual(picture);
    expect(fetched).toHaveLength(1);
  });

  it('passes on why a search failed', async () => {
    const { platform } = webPlatform(() => ({
      ok: false,
      error: { kind: 'offline', message: 'No connection' },
    }));
    const result = await gutenbergCatalog(platform, () => Promise.resolve()).search({
      text: 'alice',
      field: 'any',
      language: '',
    });
    expect(result).toEqual({ ok: false, error: { kind: 'offline', message: 'No connection' } });
  });
});

describe('cover requests', () => {
  it('skip covers no longer wanted and never hold up a search', async () => {
    const order: string[] = [];
    const { platform } = webPlatform((url) => {
      order.push(url.includes('cover') ? 'cover' : 'search');
      return url.includes('cover')
        ? { ok: false, error: { kind: 'missing', message: '404' } }
        : feed('search-alice');
    });
    const catalog = gutenbergCatalog(platform, () => Promise.resolve());
    const book = (id: string) => ({ id, title: 'T', author: '', pageUrl: '' });
    const covers = [1, 2, 3].map((id) => catalog.cover(book(String(id))));
    const skipped = catalog.cover(book('4'), () => false);
    await catalog.search({ text: 'alice', field: 'any', language: '' });
    await Promise.all([...covers, skipped]);
    expect(order[0]).toBe('cover');
    expect(order.indexOf('search')).toBeLessThan(3);
    expect(order.filter((kind) => kind === 'cover')).toHaveLength(3);
  });
});
