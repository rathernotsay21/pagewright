<script lang="ts">
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import BookCard from '../lib/library/BookCard.svelte';
  import BookMenu from '../lib/library/BookMenu.svelte';
  import Cover from '../lib/library/Cover.svelte';
  import { matchesSearch } from '../lib/library/covers';
  import { percentOf } from '../lib/library/progress';
  import { firstScreen, type Shelf } from '../lib/library/shelf.svelte';
  import type { BookSummary } from '../lib/library/types';
  import Dialog from '../lib/ui/Dialog.svelte';
  import EmptyState from '../lib/ui/EmptyState.svelte';

  interface Props {
    shelf: Shelf;
    query: string;
    searchField?: HTMLInputElement | undefined;
    /** The book being read, for the Continue strip. */
    continuing?:
      | { book: BookSummary; chapter: string; page: number; pages: number; progress: number }
      | undefined;
    oncontinue?: () => void;
    onimport: () => void;
    onpaste: () => void;
    onfolders: () => void;
    onopen: (id: number) => void;
    /** Opens a book at its place and starts typing. */
    ontype: (id: number) => void;
    onreset: (id: number) => void;
    onsample: () => void;
    /** Ask, once, whether to check for new versions. */
    askUpdates?: boolean;
    onupdates?: (on: boolean) => void;
  }

  let {
    shelf,
    query = $bindable(),
    searchField = $bindable(),
    continuing,
    oncontinue,
    onimport,
    onpaste,
    onfolders,
    onopen,
    ontype,
    onreset,
    onsample,
    askUpdates = false,
    onupdates,
  }: Props = $props();

  /** The book whose right-click menu is open; `opened` counts menus so each one starts fresh. */
  let menu:
    { book: BookSummary; x: number; y: number; from: Element | null; opened: number } | undefined =
    $state.raw();
  let opened = 0;
  let resetting: BookSummary | undefined = $state.raw();

  function showMenu(book: BookSummary, x: number, y: number) {
    opened += 1;
    menu = { book, x, y, from: document.activeElement, opened };
  }

  function closeMenu(refocus: boolean) {
    const from = menu?.from;
    menu = undefined;
    if (refocus && from instanceof HTMLElement && from.isConnected) from.focus();
  }

  const shown = $derived(shelf.books.filter((book) => matchesSearch(book, query)));
  /**
   * How many cards are drawn: a big library draws its first screen at once, then the rest a
   * screen at a time after each paint, so hundreds of books show as quickly as a few.
   */
  let drawn = $state(firstScreen);
  const cards = $derived(drawn >= shown.length ? shown : shown.slice(0, drawn));
  $effect(() => {
    if (drawn >= shown.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A timeout from inside a frame runs once that frame is painted.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        drawn += firstScreen;
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  });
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
        <button type="button" class="secondary" onclick={onpaste}>Paste text</button>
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
      <button type="button" class="secondary" onclick={onpaste}>
        <ClipboardList size={16} aria-hidden="true" /> Paste text
      </button>
      <button type="button" class="primary" onclick={onimport}>
        <Plus size={16} aria-hidden="true" /> Add books
      </button>
    </div>
    {#if askUpdates && !query.trim()}
      <section class="ask" aria-labelledby="ask-updates">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <path d="M11 3v11M6.5 9.5 11 14l4.5-4.5M4 18h14" />
        </svg>
        <div class="question">
          <h2 id="ask-updates">Get new versions?</h2>
          <p>
            Once a day, Pagewright can ask GitHub whether a newer version is out. Nothing else is
            sent.
          </p>
        </div>
        <div class="answers">
          <button type="button" class="secondary" onclick={() => onupdates?.(false)}>
            Not now
          </button>
          <button type="button" class="primary" onclick={() => onupdates?.(true)}>Turn on</button>
        </div>
      </section>
    {/if}
    {#if continuing && !query.trim()}
      {const percent = $derived(percentOf(continuing.progress))}
      <section class="continue" aria-label="Continue reading">
        <button
          type="button"
          class="thumb"
          aria-label={`Open ${continuing.book.title}`}
          onclick={() => {
            onopen(continuing.book.id);
          }}
          oncontextmenu={(event) => {
            event.preventDefault();
            showMenu(continuing.book, event.clientX, event.clientY);
          }}
        >
          <Cover
            title={continuing.book.title}
            author={continuing.book.author}
            src={shelf.covers.get(continuing.book.id)}
            waiting={continuing.book.hasCover && !shelf.covers.has(continuing.book.id)}
          />
        </button>
        <div class="where">
          <p class="what">{continuing.book.title}</p>
          <p class="detail">
            {#if continuing.chapter && continuing.chapter !== continuing.book.title}
              {continuing.chapter} ·
            {/if}
            Page {continuing.page} of {continuing.pages} · {percent}%
          </p>
          <span class="line" aria-hidden="true"><span style:width="{percent}%"></span></span>
        </div>
        <button type="button" class="primary" onclick={oncontinue}>Continue</button>
      </section>
    {/if}
    {#if shown.length === 0}
      <p class="no-match">No books match “{query.trim()}”.</p>
    {:else}
      <ul class="shelf" role="list" aria-label="Books">
        {#each cards as book (book.id)}
          <BookCard
            {book}
            cover={shelf.covers.get(book.id)}
            onopen={() => {
              onopen(book.id);
            }}
            onremove={() => {
              void shelf.remove(book);
            }}
            onmenu={(x: number, y: number) => {
              showMenu(book, x, y);
            }}
          />
        {/each}
      </ul>
    {/if}
  </div>
{/if}

{#if menu}
  {const { book } = $derived(menu)}
  {#key menu.opened}
    <BookMenu
      {book}
      x={menu.x}
      y={menu.y}
      canReveal={shelf.canReveal}
      onclose={closeMenu}
      ontype={() => {
        ontype(book.id);
      }}
      onreset={() => (resetting = book)}
      onreveal={() => void shelf.reveal(book)}
      oncover={() => void shelf.changeCover(book)}
      onremove={() => void shelf.remove(book)}
    />
  {/key}
{/if}

<Dialog
  title="Reset progress?"
  open={resetting !== undefined}
  onclose={() => (resetting = undefined)}
>
  <p>
    “{resetting?.title}” will start again from page 1. Pages you’ve typed stay in your statistics.
  </p>
  {#snippet actions()}
    <button type="submit" class="quiet">Cancel</button>
    <button
      type="submit"
      onclick={() => {
        if (resetting) onreset(resetting.id);
      }}
    >
      Reset progress
    </button>
  {/snippet}
</Dialog>

{#if shelf.removed}
  {const removed = $derived(shelf.removed)}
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

  .ask {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  .ask svg {
    flex: none;
    align-self: flex-start;
    margin-top: 1px;
    fill: none;
    stroke: var(--color-accent);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .question {
    display: grid;
    flex: 1;
    gap: 2px;
    min-width: 0;
  }

  .question h2 {
    font-size: var(--text-md);
    font-weight: 600;
  }

  .question p {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .answers {
    display: flex;
    flex: none;
    gap: var(--space-2);
  }

  .continue {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: 0 0 0 1px var(--color-line);
  }

  .thumb {
    flex: none;
    display: block;
    width: 44px;
    padding: 0;
    background: none;
  }

  .where {
    display: grid;
    flex: 1;
    gap: var(--space-1);
    min-width: 0;
  }

  .what,
  .detail {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .what {
    font-weight: 600;
  }

  .detail {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .line {
    width: min(240px, 100%);
    height: 4px;
    margin-top: var(--space-1);
    border-radius: 2px;
    overflow: hidden;
    background: var(--color-surface-sunken);
  }

  .line span {
    display: block;
    height: 100%;
    background: var(--color-accent);
  }

  .shelf {
    display: grid;
    padding: 0;
    margin: 0;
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
