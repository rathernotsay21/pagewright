import { SvelteMap } from 'svelte/reactivity';
import { imageType } from '../library/covers';
import { decoded } from '../library/decoded';
import type { WebProblem } from '../platform/types';
import type { Catalog, CatalogBook, CatalogSearch, SearchField } from './catalog';

export type BrowseStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'done' }
  | { readonly kind: 'failed'; readonly message: string };

/** Why the library couldn't be reached, in words a reader can act on. */
export function explainWeb(problem: WebProblem): string {
  switch (problem.kind) {
    case 'offline':
      return 'Pagewright couldn’t reach Project Gutenberg. Check your internet connection and try again.';
    case 'missing':
      return 'Project Gutenberg doesn’t have that any more.';
    case 'refused':
      return `Project Gutenberg turned the request down (${problem.message}). Try again in a little while.`;
    case 'failed':
      return `Something went wrong talking to Project Gutenberg: ${problem.message}`;
  }
}

/**
 * The search on the Free classics screen. It lives as long as the app, so leaving the screen to
 * type a book and coming back finds the same results.
 */
export class Browse {
  text = $state('');
  field: SearchField = $state('any');
  language = $state('');
  /** The search the results are for, so changing the box doesn't relabel them. */
  shown: CatalogSearch | undefined = $state.raw();
  books: CatalogBook[] = $state.raw([]);
  next: string | undefined = $state();
  status: BrowseStatus = $state.raw({ kind: 'idle' });
  /** Paging in progress: only one page is asked for at a time. */
  loadingMore = $state(false);
  /** Object URLs of covers, by book id; null for a book without one. */
  readonly covers = new SvelteMap<string, string | null>();

  readonly #catalog: Catalog;
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping, never shown.
  readonly #asked = new Set<string>();
  #generation = 0;

  constructor(catalog: Catalog) {
    this.#catalog = catalog;
  }

  async search(): Promise<void> {
    const search: CatalogSearch = {
      text: this.text.trim(),
      field: this.field,
      language: this.language,
    };
    if (!search.text && !search.language) return;
    const generation = ++this.#generation;
    this.status = { kind: 'searching' };
    this.shown = search;
    this.books = [];
    this.next = undefined;
    const found = await this.#catalog.search(search);
    if (generation !== this.#generation) return;
    if (!found.ok) {
      this.status = { kind: 'failed', message: explainWeb(found.error) };
      return;
    }
    this.books = [...found.value.books];
    this.next = found.value.next;
    this.status = { kind: 'done' };
  }

  /** The next page of results, when the reader scrolls to the end of these. */
  async more(): Promise<void> {
    const next = this.next;
    if (!next || this.loadingMore || this.status.kind !== 'done') return;
    const generation = this.#generation;
    this.loadingMore = true;
    const found = await this.#catalog.more(next);
    this.loadingMore = false;
    if (generation !== this.#generation) return;
    if (!found.ok) {
      this.status = { kind: 'failed', message: explainWeb(found.error) };
      return;
    }
    const seen = new Set(this.books.map((book) => book.id)); // eslint-disable-line svelte/prefer-svelte-reactivity -- a local lookup
    this.books = [...this.books, ...found.value.books.filter((book) => !seen.has(book.id))];
    this.next = found.value.next;
  }

  clear() {
    this.#generation += 1;
    this.text = '';
    this.shown = undefined;
    this.books = [];
    this.next = undefined;
    this.status = { kind: 'idle' };
  }

  /** Fetches a cover once it scrolls into view. */
  async loadCover(book: CatalogBook): Promise<void> {
    if (this.#asked.has(book.id)) return;
    this.#asked.add(book.id);
    const bytes = await this.#catalog.cover(book, () =>
      this.books.some((shown) => shown.id === book.id),
    );
    if (!bytes) {
      // Not fetched because the results changed: ask again if the book shows up again.
      if (!this.books.some((shown) => shown.id === book.id)) this.#asked.delete(book.id);
      else this.covers.set(book.id, null);
      return;
    }
    const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: imageType(bytes) });
    const url = URL.createObjectURL(blob);
    await decoded(url);
    this.covers.set(book.id, url);
  }

  download(book: CatalogBook) {
    return this.#catalog.download(book);
  }
}
