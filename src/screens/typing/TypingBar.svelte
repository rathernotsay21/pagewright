<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import { formatAccuracy, formatWpm } from '../../lib/stats/format';
  import type { Snippet } from 'svelte';

  interface Props {
    book: string;
    chapter: string;
    page: number;
    pages: number;
    /** For a timed test or drill: the time left, shown in place of the page number. */
    timeLeft?: string | undefined;
    /** Undefined when live stats are hidden. */
    stats: { wpm: number; accuracy: number } | undefined;
    paused: boolean;
    settingsOpen: boolean;
    onback: () => void;
    backLabel?: string;
    onrestart: () => void;
    onsettings: () => void;
    settingsPanel: Snippet;
  }

  let {
    book,
    chapter,
    page,
    pages,
    timeLeft,
    stats,
    paused,
    settingsOpen,
    onback,
    backLabel = 'Back to library',
    onrestart,
    onsettings,
    settingsPanel,
  }: Props = $props();

  let anchor: HTMLElement | undefined = $state();

  // A click anywhere outside the settings button and panel closes the panel, as menus do.
  $effect(() => {
    if (!settingsOpen) return;
    const onpointerdown = (event: PointerEvent) => {
      if (event.target instanceof Node && !anchor?.contains(event.target)) onsettings();
    };
    window.addEventListener('pointerdown', onpointerdown);
    return () => {
      window.removeEventListener('pointerdown', onpointerdown);
    };
  });
</script>

<header class="bar" data-tauri-drag-region>
  <div class="start" data-tauri-drag-region>
    <IconButton label={backLabel} onclick={onback}>
      <ArrowLeft size={18} strokeWidth={1.75} />
    </IconButton>
  </div>
  <div class="center" data-tauri-drag-region>
    <span class="book" title={book}>{book}</span>
    {#if chapter && chapter !== book}
      <span class="sep" aria-hidden="true">·</span>
      <span class="chapter" title={chapter}>{chapter}</span>
    {/if}
    <span class="sep" aria-hidden="true">·</span>
    {#if timeLeft !== undefined}
      <span class="time" role="timer" aria-label="{timeLeft} left">{timeLeft} left</span>
    {:else}
      <span>Page {page} of {pages}</span>
    {/if}
    {#if stats}
      <span class="sep" aria-hidden="true">·</span>
      <span
        class="stat"
        title="Words per minute: correct characters ÷ 5, per minute of active typing. The clock pauses when you stop."
        aria-label="{formatWpm(stats.wpm)} words per minute"
      >
        <b>{formatWpm(stats.wpm)}</b> wpm
      </span>
      <span
        class="stat"
        title="Accuracy: correct keystrokes ÷ all keystrokes. Fixed mistakes still count."
        aria-label="{formatAccuracy(stats.accuracy)} accuracy"
      >
        <b>{formatAccuracy(stats.accuracy)}</b>
      </span>
    {/if}
    {#if paused}
      <span class="paused" role="status">Timer paused</span>
    {/if}
  </div>
  <div class="end" data-tauri-drag-region>
    <IconButton label={timeLeft === undefined ? 'Restart page' : 'Start over'} onclick={onrestart}>
      <RotateCcw size={17} strokeWidth={1.75} />
    </IconButton>
    <div class="anchor" bind:this={anchor}>
      <IconButton label="Typing settings" aria-expanded={settingsOpen} onclick={onsettings}>
        <SlidersHorizontal size={17} strokeWidth={1.75} />
      </IconButton>
      {#if settingsOpen}
        <div class="panel">{@render settingsPanel()}</div>
      {/if}
    </div>
  </div>
</header>

<style>
  .bar {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    height: var(--toolbar-height);
    padding-inline: calc(var(--space-3) + var(--toolbar-inset-start)) var(--space-3);
  }

  .center {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .book {
    max-width: 200px;
    overflow: hidden;
    color: var(--color-ink);
    text-overflow: ellipsis;
  }

  .chapter {
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .time {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: var(--color-ink);
  }

  .stat b {
    font-weight: 600;
    color: var(--color-ink);
  }

  .paused {
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-surface-sunken);
    font-size: var(--text-xs);
  }

  .end {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-1);
  }

  .anchor {
    position: relative;
  }

  .panel {
    position: absolute;
    top: calc(100% + var(--space-1));
    right: 0;
    z-index: 10;
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 8px 28px var(--color-shadow);
    animation: appear var(--duration-quick) var(--ease-out);
  }

  @keyframes appear {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
