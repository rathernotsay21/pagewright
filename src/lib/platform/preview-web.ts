import type { FileProblem, Outcome, WebProblem } from './types';

/**
 * The browser preview and screen tests can't reach Project Gutenberg, so they get saved answers
 * (tests/fixtures/gutenberg) instead. Loaded only by the in-memory platform, only in development.
 */
const feeds = import.meta.glob<string>('../../../tests/fixtures/gutenberg/*.xml', {
  query: '?raw',
  import: 'default',
});
const files = import.meta.glob<string>(
  ['../../../tests/fixtures/pictures/cover.png', '../../../tests/fixtures/books/alice-epub3.epub'],
  { query: '?url', import: 'default' },
);

const missing = (url: string): Outcome<Uint8Array, WebProblem> => ({
  ok: false,
  error: { kind: 'missing', message: `404 Not Found: ${url}` },
});

async function fileAt(path: string): Promise<Uint8Array | undefined> {
  const load = files[path];
  if (!load) return undefined;
  const response = await fetch(await load());
  return new Uint8Array(await response.arrayBuffer());
}

/** Saved answers for the addresses the catalog asks for: searches, covers and EPUBs. */
export async function previewFetch(url: string): Promise<Outcome<Uint8Array, WebProblem>> {
  const address = new URL(url);
  if (address.pathname.startsWith('/ebooks/search.opds')) {
    const query = address.searchParams.get('query') ?? '';
    const name = address.searchParams.has('start_index')
      ? 'search-alice-26'
      : /\bl\.fr\b/.test(query)
        ? 'search-alice-french'
        : 'search-alice';
    const load = feeds[`../../../tests/fixtures/gutenberg/${name}.xml`];
    return load ? { ok: true, value: new TextEncoder().encode(await load()) } : missing(url);
  }
  // Only Alice (11) has a cover here, so the rest show the generated ones.
  if (address.pathname === '/cache/epub/11/pg11.cover.small.jpg') {
    const bytes = await fileAt('../../../tests/fixtures/pictures/cover.png');
    return bytes ? { ok: true, value: bytes } : missing(url);
  }
  if (/^\/ebooks\/\d+\.epub\.noimages$/.test(address.pathname)) {
    const bytes = await fileAt('../../../tests/fixtures/books/alice-epub3.epub');
    return bytes ? { ok: true, value: bytes } : missing(url);
  }
  return missing(url);
}

/** The bundled classics, which the development server serves from src-tauri/classics. */
export async function previewStarter(file: string): Promise<Outcome<Uint8Array, FileProblem>> {
  const response = await fetch(`/classics/${encodeURIComponent(file)}`);
  if (!response.ok)
    return { ok: false, error: { kind: 'missing', message: `${file} isn’t bundled here.` } };
  return { ok: true, value: new Uint8Array(await response.arrayBuffer()) };
}
