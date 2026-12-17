<script lang="ts">
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import BookCard from '../lib/library/BookCard.svelte';
  import { matchesSearch } from '../lib/library/covers';
  import type { Shelf } from '../lib/library/shelf.svelte';
  import EmptyState from '../lib/ui/EmptyState.svelte';

  interface Props {
    shelf: Shelf;
    query: string;
    searchField?: HTMLInputElement | undefined;
    onimport: () => void;
    onfolders: () => void;
    onopen: (id: number) => void;
    onsample: () => void;
  }

  let {
    shelf,
    query = $bindable(),
    searchField = $bindable(),
    onimport,
    onfolders,
    onopen,
    onsample,
  }: Props = $props();

  const shown = $derived(shelf.books.filter((book) => matchesSearch(book, query)));
  const count = $derived(
    shelf.books.length === 1 ? '1 book' : `${String(shelf.books.length)} books`,
  );
</script>

{#if shelf.loaded && shelf.books.length === 0}
  <EmptyState
    message="Add an EPUB, PDF or TXT book to type it page by page. You can also drop books onto this window."
  >
    {#snippet action()}
      <div class="actions">
        <button type="button" class="primary" onclick={onimport}>Choose books…</button>
        <button type="button" class="secondary" onclick={onsample}>Type a sample page</button>
      </div>
    {/snippet}
  </EmptyState>
{:else if shelf.loaded}
  <div class="library">
    <div class="bar">
      <label class="search">
        <Search size={16} aria-hidden="true" />
        <input
          bind:this={searchField}
          bind:value={query}
          type="search"
          placeholder="Search title or author"
          aria-label="Search your library"
          onkeydown={(event) => {
            if (event.key === 'Escape' && query) {
              event.stopPropagation();
              query = '';
            }
          }}
        />
      </label>
      <p class="count">{count}</p>
      <button type="button" class="secondary" onclick={onfolders}>
        <FolderOpen size={16} aria-hidden="true" /> Folders
      </button>
      <button type="button" class="primary" onclick={onimport}>
        <Plus size={16} aria-hidden="true" /> Add books
      </button>
    </div>
    {#if shown.length === 0}
      <p class="no-match">No books match “{query.trim()}”.</p>
    {:else}
      <ul class="shelf" aria-label="Books">
        {#each shown as book (book.id)}
          <BookCard
            {book}
            cover={shelf.covers.get(book.id)}
            onopen={() => {
              onopen(book.id);
            }}
            onremove={() => {
              void shelf.remove(book);
            }}
          />
        {/each}
      </ul>
    {/if}
  </div>
{/if}

{#if shelf.removed}
  {@const removed = shelf.removed}
  <div class="toast" role="status">
    <span>Removed “{removed.title}”.</span>
    <button type="button" onclick={() => void shelf.undo()}>Undo</button>
  </div>
{/if}

<style>
  .library {
    display: grid;
    gap: var(--space-5);
    padding: var(--space-5) var(--space-6) var(--space-7);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .search {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: min(320px, 100%);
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

  .count {
    margin-right: auto;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    gap: var(--space-3);
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .primary {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }

  .secondary {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  .shelf {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
    gap: var(--space-6) var(--space-5);
  }

  .no-match {
    padding: var(--space-7) 0;
    color: var(--color-text-secondary);
    text-align: center;
  }

  .toast {
    position: fixed;
    bottom: var(--space-5);
    left: 50%;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-ink);
    color: var(--color-page);
    font-size: var(--text-sm);
    box-shadow: 0 8px 24px var(--color-shadow);
    transform: translateX(-50%);
  }

  .toast button {
    padding: var(--space-1) var(--space-3);
    background: transparent;
    color: var(--color-page);
    text-decoration: underline;
  }
</style>
