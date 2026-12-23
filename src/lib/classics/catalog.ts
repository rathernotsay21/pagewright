import type { Outcome, Platform, WebProblem } from '../platform/types';
import { parseOpds, type OpdsEntry } from './opds';

/**
 * A free library Pagewright can search and download from. Only Project Gutenberg for now; it is
 * kept behind this small interface because Gutenberg plans to retire its XML (OPDS 1) feeds in 2027.
 */
export interface Catalog {
  search(search: CatalogSearch): Promise<Outcome<CatalogPage, WebProblem>>;
  /** The page after one already shown, by the `next` it came with. */
  more(next: string): Promise<Outcome<CatalogPage, WebProblem>>;
  /**
   * The book's cover picture, or undefined when it has none. `wanted` is asked just before the
   * request goes out, so covers of results already cleared away aren't fetched.
   */
  cover(book: CatalogBook, wanted?: () => boolean): Promise<Uint8Array | undefined>;
  download(book: CatalogBook): Promise<Outcome<Uint8Array, WebProblem>>;
}

export type SearchField = 'any' | 'title' | 'author';

export interface CatalogSearch {
  readonly text: string;
  readonly field: SearchField;
  /** A language code such as "fr", or "" for any language. */
  readonly language: string;
}

export interface CatalogBook {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  /** The book's page on the library's website, kept as its source. */
  readonly pageUrl: string;
}

export interface CatalogPage {
  readonly books: readonly CatalogBook[];
  /** Where the next page of results is, if there is one. */
  readonly next: string | undefined;
}

/** The languages Project Gutenberg has the most books in, for the search filter. */
export const languages: readonly { readonly code: string; readonly name: string }[] = [
  { code: '', name: 'Any language' },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'es', name: 'Spanish' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'nl', name: 'Dutch' },
  { code: 'fi', name: 'Finnish' },
  { code: 'sv', name: 'Swedish' },
  { code: 'la', name: 'Latin' },
  { code: 'zh', name: 'Chinese' },
];

const site = 'https://www.gutenberg.org';
/** Search results are kept a day; covers a month, which is also how long the cache keeps anything. */
const searchKeptMs = 24 * 60 * 60 * 1000;
const coverKeptMs = 30 * 24 * 60 * 60 * 1000;
/** Requests go one at a time, at least this far apart, as Gutenberg asks of programs. */
export const requestGapMs = 500;
/** Saved in place of a cover a book doesn't have, so it isn't asked for again. */
const noCover = '-';

/** Gutenberg's search words: "t." narrows a word to titles, "a." to authors, "l." to a language. */
export function gutenbergQuery(search: CatalogSearch): string {
  const prefix = search.field === 'title' ? 't.' : search.field === 'author' ? 'a.' : '';
  const words = search.text
    .split(/\s+/)
    .map((word) => word.replace(/^[a-z]\./i, '').trim())
    .filter(Boolean)
    .map((word) => prefix + word);
  if (search.language) words.push(`l.${search.language}`);
  return words.join(' ');
}

export function searchUrl(search: CatalogSearch): string {
  return `${site}/ebooks/search.opds/?query=${encodeURIComponent(gutenbergQuery(search))}&sort_order=downloads`;
}

/**
 * Gutenberg marks each search result with a small icon of its kind, and that is the only sign of
 * an audiobook, which has no text to type. This is the end of the audiobook icon's data.
 */
const audiobookIcon = 'dEVYdFNvZnR3YXJlAEFkb2JlIEltYWdlUmVhZHlxyWU8AAAAAElFTkSuQmCC';

/** A book entry of a Gutenberg feed; the rest are links to author and subject lists, or audiobooks. */
export function bookOf(entry: OpdsEntry): CatalogBook | undefined {
  const id = /\/ebooks\/(\d+)\.opds$/.exec(entry.id)?.[1];
  if (!id || !entry.title) return undefined;
  if (
    entry.links.some((link) => link.rel.endsWith('/thumbnail') && link.href.endsWith(audiobookIcon))
  )
    return undefined;
  // Without an author, Gutenberg shows the download count instead.
  const author = /^[\d,]+ downloads?$/i.test(entry.content) ? '' : entry.content;
  return { id, title: entry.title, author, pageUrl: `${site}/ebooks/${id}` };
}

export const coverUrl = (book: CatalogBook) =>
  `${site}/cache/epub/${book.id}/pg${book.id}.cover.small.jpg`;

/** The EPUB without pictures, which is all typing needs and the smallest download. */
export const downloadUrl = (book: CatalogBook) => `${site}/ebooks/${book.id}.epub.noimages`;

/** Only addresses on Gutenberg's own site are followed. */
function onSite(href: string): string | undefined {
  try {
    const url = new URL(href, site);
    return url.origin === site ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const toBase64 = (bytes: Uint8Array) => {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
};
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

export function gutenbergCatalog(
  platform: Platform,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
  now: () => number = Date.now,
): Catalog {
  /**
   * Requests wait their turn in a lane, spaced out. Covers have a lane of their own so a page of
   * them never holds up a search or a download.
   */
  const lane = () => {
    let queue: Promise<unknown> = Promise.resolve();
    let last = -Infinity;
    return <T>(request: () => Promise<T>): Promise<T> => {
      const turn = queue.then(async () => {
        const gap = last + requestGapMs - now();
        if (gap > 0) await wait(gap);
        last = now();
        return request();
      });
      queue = turn.catch(() => undefined);
      return turn;
    };
  };
  const main = lane();
  const covers = lane();
  const fetchPaced = (url: string) => main(() => platform.fetchFromWeb(url));

  const page = async (url: string): Promise<Outcome<CatalogPage, WebProblem>> => {
    const cached = await platform.cachedWebPage(url, searchKeptMs);
    let feed = cached.ok && cached.value !== null ? parseOpds(cached.value) : undefined;
    if (!feed) {
      const fetched = await fetchPaced(url);
      if (!fetched.ok) return fetched;
      const xml = new TextDecoder().decode(fetched.value);
      feed = parseOpds(xml);
      // An error page sent as if it were the results isn't kept, so the next search asks again.
      if (!feed)
        return {
          ok: false,
          error: {
            kind: 'failed',
            message: 'it didn’t send a list of books. Try again in a little while.',
          },
        };
      await platform.cacheWebPage(url, xml);
    }
    const books = feed.entries.map(bookOf).filter((book) => book !== undefined);
    return { ok: true, value: { books, next: feed.next ? onSite(feed.next) : undefined } };
  };

  return {
    search: (search) => page(searchUrl(search)),
    more: (next) => {
      const url = onSite(next);
      return url
        ? page(url)
        : Promise.resolve({ ok: false, error: { kind: 'refused', message: next } });
    },
    cover: async (book, wanted = () => true) => {
      const url = coverUrl(book);
      const cached = await platform.cachedWebPage(url, coverKeptMs);
      if (cached.ok && cached.value !== null)
        return cached.value === noCover ? undefined : fromBase64(cached.value);
      const fetched = await covers(async () => (wanted() ? platform.fetchFromWeb(url) : undefined));
      if (!fetched) return undefined;
      if (fetched.ok) {
        await platform.cacheWebPage(url, toBase64(fetched.value));
        return fetched.value;
      }
      if (fetched.error.kind === 'missing') await platform.cacheWebPage(url, noCover);
      return undefined;
    },
    download: (book) => fetchPaced(downloadUrl(book)),
  };
}
