<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import type { Attachment } from 'svelte/attachments';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import type { Browse } from '../lib/classics/browse.svelte';
  import { languages, type CatalogBook, type SearchField } from '../lib/classics/catalog';
  import { starters, type Starter } from '../lib/classics/starter';
  import Cover from '../lib/library/Cover.svelte';
  import type { Shelf } from '../lib/library/shelf.svelte';
  import type { BookFile, Platform } from '../lib/platform/types';

  interface Props {
    browse: Browse;
    shelf: Shelf;
    platform: Platform;
    /** Whether the classics that come with Pagewright are shown. */
    showStarter: boolean;
    onstarter: (show: boolean) => void;
    onopen: (id: number) => void;
  }

  let { browse, shelf, platform, showStarter, onstarter, onopen }: Props = $props();

  /** Books already on the shelf, by the page they came from. */
  const onShelf = $derived(
    new Map(
      shelf.books.flatMap((book) => (book.sourceUrl ? [[book.sourceUrl, book.id] as const] : [])),
    ),
  );
  /** Books being added now, by the page they come from. */
  const adding = new SvelteSet<string>();

  async function add(sourceUrl: string, file: BookFile) {
    adding.add(sourceUrl);
    try {
      await shelf.add([file]);
    } finally {
      adding.delete(sourceUrl);
    }
  }

  function addStarter(starter: Starter) {
    void add(starter.sourceUrl, {
      name: starter.file,
      path: undefined,
      about: {
        title: starter.title,
        author: starter.author,
        sourceUrl: starter.sourceUrl,
        ...(starter.cover ? {} : { plainCover: true }),
      },
      read: () => platform.readStarter(starter.file),
    });
  }

  /** The starter shelf's cover art, as object URLs by cover file, read once the shelf shows. */
  const starterCovers = new SvelteMap<string, string>();
  let coversRead = false;

  $effect(() => {
    if (!showStarter || coversRead) return;
    coversRead = true;
    for (const { cover } of starters) {
      if (!cover) continue;
      void platform.readStarter(cover).then((read) => {
        if (!read.ok) return;
        const bytes = new Uint8Array(read.value);
        starterCovers.set(cover, URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })));
      });
    }
  });

  $effect(() => () => {
    for (const url of starterCovers.values()) URL.revokeObjectURL(url);
  });

  function download(book: CatalogBook) {
    void add(book.pageUrl, {
      name: `${book.title}.epub`,
      path: undefined,
      about: { sourceUrl: book.pageUrl },
      read: async () => {
        const fetched = await browse.download(book);
        if (fetched.ok) return fetched;
        return {
          ok: false,
          error: {
            // Gutenberg has no EPUB for this one (an audiobook, or music).
            kind: fetched.error.kind === 'missing' ? 'not-a-book' : 'failed',
            message:
              fetched.error.kind === 'offline'
                ? 'Pagewright couldn’t reach Project Gutenberg'
                : fetched.error.message,
          },
        };
      },
    });
  }

  /** Runs once when the element scrolls into view (or near it). */
  const whenSeen =
    (seen: () => void, again = false): Attachment<HTMLElement> =>
    (element) => {
      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          seen();
          if (!again) observer.disconnect();
        },
        { rootMargin: '200px' },
      );
      observer.observe(element);
      return () => {
        observer.disconnect();
      };
    };

  const fields: { value: SearchField; label: string }[] = [
    { value: 'any', label: 'Title or author' },
    { value: 'title', label: 'Title' },
    { value: 'author', label: 'Author' },
  ];

  const books = starters.filter((starter) => starter.kind === 'book');
  const papers = starters.filter((starter) => starter.kind === 'paper');
  const searching = $derived(browse.shown !== undefined);
</script>

{#snippet action(sourceUrl: string, title: string, onadd: () => void)}
  {@const id = onShelf.get(sourceUrl)}
  {#if id !== undefined}
    <button
      type="button"
      class="secondary"
      aria-label={`Open ${title}`}
      onclick={() => {
        onopen(id);
      }}
    >
      Open
    </button>
  {:else if adding.has(sourceUrl)}
    <button type="button" class="primary" disabled>Adding…</button>
  {:else}
    <button type="button" class="primary" aria-label={`Add ${title}`} onclick={onadd}>Add</button>
  {/if}
{/snippet}

{#snippet starterShelf(title: string, list: readonly Starter[])}
  <section class="group" aria-label={title}>
    <h3>{title}</h3>
    <ul class="grid">
      {#each list as starter (starter.file)}
        <li class="card">
          <span class="cover">
            <Cover
              title={starter.title}
              author={starter.author}
              src={starter.cover ? starterCovers.get(starter.cover) : undefined}
            />
          </span>
          <span class="title">{starter.title}</span>
          <span class="author">{starter.author}</span>
          {@render action(starter.sourceUrl, starter.title, () => {
            addStarter(starter);
          })}
        </li>
      {/each}
    </ul>
  </section>
{/snippet}

<div class="classics">
  <form
    class="bar"
    role="search"
    aria-label="Search Project Gutenberg"
    onsubmit={(event) => {
      event.preventDefault();
      void browse.search();
    }}
  >
    <label class="search">
      <Search size={16} aria-hidden="true" />
      <input
        bind:value={browse.text}
        type="search"
        placeholder="Search 75,000 free books"
        aria-label="Search Project Gutenberg"
        onkeydown={(event) => {
          if (event.key === 'Escape' && browse.text) {
            event.stopPropagation();
            browse.clear();
          }
        }}
      />
    </label>
    <select bind:value={browse.field} aria-label="Search in">
      {#each fields as field (field.value)}
        <option value={field.value}>{field.label}</option>
      {/each}
    </select>
    <select bind:value={browse.language} aria-label="Language">
      {#each languages as language (language.code)}
        <option value={language.code}>{language.name}</option>
      {/each}
    </select>
    <button type="submit" class="primary" disabled={!browse.text.trim() && !browse.language}>
      Search
    </button>
  </form>

  {#if searching}
    <section
      class="results"
      aria-label="Project Gutenberg results"
      aria-busy={browse.status.kind === 'searching'}
    >
      <div class="heading">
        <h2>Project Gutenberg</h2>
        <button
          type="button"
          class="quiet"
          onclick={() => {
            browse.clear();
          }}
        >
          Clear search
        </button>
      </div>
      {#if browse.status.kind === 'searching'}
        <p class="note" role="status">Searching…</p>
      {:else if browse.status.kind === 'failed'}
        <div class="note problem" role="alert">
          <p>{browse.status.message}</p>
          <button type="button" class="secondary" onclick={() => void browse.search()}>
            Try again
          </button>
        </div>
      {:else if browse.books.length === 0}
        <p class="note">No free books match “{browse.shown?.text}”.</p>
      {/if}
      {#if browse.books.length > 0}
        <ul class="grid">
          {#each browse.books as book (book.id)}
            <li
              class="card"
              {@attach whenSeen(() => {
                void browse.loadCover(book);
              })}
            >
              <span class="cover">
                <Cover
                  title={book.title}
                  author={book.author}
                  src={browse.covers.get(book.id) ?? undefined}
                />
              </span>
              <span class="title">{book.title}</span>
              <span class="author">{book.author}</span>
              {@render action(book.pageUrl, book.title, () => {
                download(book);
              })}
            </li>
          {/each}
        </ul>
        {#if browse.next && browse.status.kind === 'done'}
          {#key browse.books.length}
            <div
              class="more"
              {@attach whenSeen(() => {
                void browse.more();
              })}
            >
              {#if browse.loadingMore}<p class="note" role="status">Loading more…</p>{/if}
            </div>
          {/key}
        {/if}
      {/if}
    </section>
  {/if}

  {#if searching}
    <!-- The starter shelf waits below the search until the results are cleared. -->
  {:else if showStarter}
    <section class="starter" aria-label="Starter shelf">
      <div class="heading">
        <h2>Starter shelf</h2>
        <button
          type="button"
          class="quiet"
          onclick={() => {
            onstarter(false);
          }}
        >
          Hide
        </button>
      </div>
      <p class="intro">Classics that come with Pagewright, ready to add without a connection.</p>
      {@render starterShelf('Books', books)}
      {@render starterShelf('Papers', papers)}
    </section>
  {:else}
    <p class="note">
      Search Project Gutenberg above, or
      <button
        type="button"
        class="link"
        onclick={() => {
          onstarter(true);
        }}
      >
        show the starter shelf
      </button>.
    </p>
  {/if}

  <p class="credit">
    Free books from Project Gutenberg, in the public domain in the United States. Check the laws
    where you live before sharing them.
  </p>
</div>

<style>
  .classics {
    display: grid;
    gap: var(--space-6);
    padding: var(--space-5) var(--space-6) var(--space-7);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .search {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex: 1;
    min-width: 200px;
    max-width: 420px;
    padding: 0 var(--space-3);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text-secondary);
  }

  .search:focus-within {
    border-color: var(--color-accent);
  }

  input {
    flex: 1;
    min-width: 0;
    height: 32px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--color-ink);
    font: inherit;
    font-size: var(--text-sm);
  }

  select {
    height: 34px;
    padding: 0 var(--space-2);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-ink);
    font: inherit;
    font-size: var(--text-sm);
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  button:disabled {
    opacity: 0.6;
  }

  .primary {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }

  .secondary {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  .quiet {
    padding: var(--space-1) var(--space-2);
    background: none;
    color: var(--color-text-secondary);
    font-weight: 500;
  }

  .quiet:hover {
    color: var(--color-ink);
  }

  .link {
    display: inline;
    padding: 0;
    background: none;
    color: var(--color-accent);
    font: inherit;
    text-decoration: underline;
  }

  .heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  h3 {
    margin-bottom: var(--space-3);
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--color-text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .starter,
  .results {
    display: grid;
    gap: var(--space-4);
  }

  .intro,
  .note,
  .credit {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .problem {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .grid {
    display: grid;
    padding: 0;
    margin: 0;
    grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
    gap: var(--space-6) var(--space-5);
  }

  .card {
    display: grid;
    grid-template-rows: auto auto auto 1fr;
    gap: var(--space-1);
    list-style: none;
  }

  .card .cover {
    display: block;
    margin-bottom: var(--space-2);
  }

  .card button {
    justify-self: start;
    align-self: end;
    margin-top: var(--space-2);
    padding: var(--space-1) var(--space-4);
  }

  .title,
  .author {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .title {
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.3;
  }

  .author {
    -webkit-line-clamp: 1;
    line-clamp: 1;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .more {
    min-height: 40px;
  }

  .credit {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-line);
  }
</style>
