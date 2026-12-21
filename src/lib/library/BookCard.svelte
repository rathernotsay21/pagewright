<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import Cover from './Cover.svelte';
  import { percentOf } from './progress';
  import type { BookSummary } from './types';

  interface Props {
    book: BookSummary;
    cover: string | undefined;
    onopen: () => void;
    onremove: () => void;
    /** Opens the book's menu at a point on screen. */
    onmenu: (x: number, y: number) => void;
  }

  let { book, cover, onopen, onremove, onmenu }: Props = $props();
  let card: HTMLElement | undefined = $state();

  /** Below the cover's top corner, for a menu opened from the keyboard. */
  function menuAtCover() {
    const box = (card?.querySelector('.cover') ?? card)?.getBoundingClientRect();
    if (box) onmenu(box.left + 12, box.top + 24);
  }
  const percent = $derived(percentOf(book.progress));
</script>

<li class="book" bind:this={card}>
  <button
    type="button"
    class="open"
    aria-label={`${book.author ? `${book.title}, ${book.author}` : book.title}${percent > 0 ? `, ${String(percent)}% typed` : ''}`}
    data-book={book.id}
    onclick={onopen}
    oncontextmenu={(event) => {
      event.preventDefault();
      // A menu key press arrives as a right-click with no position.
      if (event.clientX === 0 && event.clientY === 0) menuAtCover();
      else onmenu(event.clientX, event.clientY);
    }}
    onkeydown={(event) => {
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        onremove();
      } else if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
        event.preventDefault();
        menuAtCover();
      }
    }}
  >
    <span class="cover">
      <Cover
        title={book.title}
        author={book.author}
        src={cover}
        waiting={book.hasCover && !cover}
        progress={book.progress}
      />
    </span>
    <span class="title">{book.title}</span>
    {#if book.author}<span class="author">{book.author}</span>{/if}
  </button>
  <button
    type="button"
    class="remove"
    aria-label={`Remove ${book.title}`}
    title="Remove from library"
    onclick={onremove}
  >
    <X size={14} strokeWidth={2.25} />
  </button>
</li>

<style>
  .book {
    position: relative;
    list-style: none;
  }

  .open {
    display: grid;
    gap: var(--space-1);
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
  }

  .cover {
    display: block;
    margin-bottom: var(--space-2);
    border-radius: var(--radius-sm);
    transition: transform var(--duration-quick) var(--ease-out);
  }

  .open:hover .cover,
  .open:focus-visible .cover {
    transform: translateY(-2px);
  }

  .open:focus-visible {
    outline: none;
  }

  .open:focus-visible .cover {
    outline: 2px solid var(--color-accent);
    outline-offset: 3px;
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

  .remove {
    position: absolute;
    top: var(--space-2);
    right: var(--space-2);
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--color-ink);
    box-shadow: 0 1px 4px var(--color-shadow);
    opacity: 0;
    transition: opacity var(--duration-quick) var(--ease-out);
  }

  .book:hover .remove,
  .book:focus-within .remove {
    opacity: 1;
  }
</style>
