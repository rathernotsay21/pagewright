<script lang="ts">
  import { onMount } from 'svelte';
  import type { BookSummary } from './types';

  interface Props {
    book: BookSummary;
    /** Where the menu opens: the pointer, or the book when opened from the keyboard. */
    x: number;
    y: number;
    canReveal: boolean;
    /** `refocus` is true when the menu closed from the keyboard or a choice, not a click away. */
    onclose: (refocus: boolean) => void;
    ontype: () => void;
    onreset: () => void;
    onreveal: () => void;
    oncover: () => void;
    onremove: () => void;
  }

  let { book, x, y, canReveal, onclose, ontype, onreset, onreveal, oncover, onremove }: Props =
    $props();
  let menu: HTMLElement | undefined = $state();
  let left = $state(0);
  let top = $state(0);

  // Opened books may have a page part-way typed, which doesn't show in their progress.
  const started = $derived(book.progress > 0 || book.openedAt !== null);
  const items = $derived([
    { label: started ? 'Continue typing' : 'Start typing', run: ontype },
    { label: 'Reset progress…', run: onreset, disabled: !started },
    'separator',
    {
      label: 'Show file in folder',
      run: onreveal,
      disabled: !canReveal || book.sourcePath === null,
    },
    { label: 'Change cover…', run: oncover },
    'separator',
    { label: 'Remove from library', run: onremove },
  ] as const);

  function buttons(): HTMLButtonElement[] {
    return menu
      ? [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')]
      : [];
  }

  function onkeydown(event: KeyboardEvent) {
    const list = buttons();
    const index = list.findIndex((item) => item === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: list.length - 1,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      list[(target + list.length) % list.length]?.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      onclose(true);
    }
  }

  onMount(() => {
    // Keep the whole menu on screen, flipping it above or left of the pointer near an edge.
    const margin = 8;
    const { width, height } = menu?.getBoundingClientRect() ?? { width: 0, height: 0 };
    left = x + width + margin > innerWidth ? Math.max(margin, x - width) : x;
    top = y + height + margin > innerHeight ? Math.max(margin, y - height) : y;
    buttons()[0]?.focus();

    const outside = (event: Event) => {
      if (!(event.target instanceof Node) || !menu?.contains(event.target)) onclose(false);
    };
    const close = () => {
      onclose(false);
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('contextmenu', outside, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('contextmenu', outside, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  });
</script>

<div
  class="menu"
  role="menu"
  tabindex="-1"
  aria-label={`${book.title} options`}
  bind:this={menu}
  style:left="{left}px"
  style:top="{top}px"
  {onkeydown}
>
  {#each items as item, index (index)}
    {#if item === 'separator'}
      <div class="separator" role="separator"></div>
    {:else}
      <button
        type="button"
        role="menuitem"
        tabindex="-1"
        disabled={'disabled' in item && item.disabled}
        onclick={() => {
          // Run first: closing lets go of the book the menu is for.
          item.run();
          onclose(true);
        }}
      >
        {item.label}
      </button>
    {/if}
  {/each}
</div>

<style>
  .menu {
    position: fixed;
    z-index: 20;
    min-width: 220px;
    padding: var(--space-1);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 8px 28px var(--color-shadow);
    animation: appear var(--duration-quick) var(--ease-out);
  }

  button {
    display: block;
    width: 100%;
    border: 0;
    border-radius: var(--radius-sm);
    padding: 6px var(--space-3);
    background: transparent;
    color: var(--color-ink);
    font-size: var(--text-md);
    text-align: start;
  }

  button:not(:disabled):hover,
  button:not(:disabled):focus {
    outline: none;
    background: var(--color-accent-soft);
  }

  button:disabled {
    color: var(--color-text-secondary);
    opacity: 0.6;
  }

  .separator {
    height: 1px;
    margin: var(--space-1) var(--space-2);
    background: var(--color-line);
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
