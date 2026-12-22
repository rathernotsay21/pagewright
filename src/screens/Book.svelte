<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Info from '@lucide/svelte/icons/info';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { SvelteSet } from 'svelte/reactivity';
  import Cover from '../lib/library/Cover.svelte';
  import {
    averageOf,
    bookProgress,
    nextUntyped,
    pagesDone,
    percentOf,
    typedSpans,
  } from '../lib/library/progress';
  import type { ReadingPage } from '../lib/library/reading';
  import { sourceOf } from '../lib/classics/starter';
  import type { Draft, PageTyped, StoredBook } from '../lib/library/types';
  import { formatAccuracy, formatWpm } from '../lib/stats/format';
  import Dialog from '../lib/ui/Dialog.svelte';

  interface Props {
    book: StoredBook;
    cover: string | undefined;
    pages: readonly ReadingPage[];
    typed: readonly PageTyped[];
    /** Pages typed part-way. */
    drafts?: readonly Draft[];
    /** The page (1-based) to pick up from. */
    current: number;
    onpage: (page: number) => void;
    onskip: (chapter: number, skipped: boolean) => void;
    onreset: () => void;
    onback: () => void;
    /** Opens the book's source page in the browser. */
    onlink: (url: string) => void;
  }

  let {
    book,
    cover,
    pages,
    typed,
    drafts = [],
    current,
    onpage,
    onskip,
    onreset,
    onback,
    onlink,
  }: Props = $props();
  const source = $derived(book.sourceUrl ? sourceOf(book.sourceUrl) : undefined);

  const spans = $derived(typedSpans(book.chapters, typed));
  const progress = $derived(bookProgress(book.chapters, spans));
  const done = $derived(pagesDone(book.chapters, spans, pages));
  const average = $derived(averageOf(typed));
  /** Pages (1-based) typed part-way. */
  const started = $derived.by(() => {
    const ranges = new Set(
      drafts.map((d) => `${String(d.chapter)}:${String(d.start)}:${String(d.end)}`),
    );
    return new Set(
      pages.flatMap((page, index) =>
        ranges.has(`${String(page.chapterIndex)}:${String(page.start)}:${String(page.end)}`)
          ? [index + 1]
          : [],
      ),
    );
  });
  const percent = $derived(percentOf(progress.fraction));
  const pagesTyped = $derived(done.filter(Boolean).length);
  const included = $derived(book.chapters.filter((chapter) => !chapter.skipped).length);
  const chaptersTyped = $derived(progress.chapters.filter((chapter) => chapter.done).length);
  /** Where Continue goes: the saved place, or the next untyped page after it. */
  const resume = $derived(nextUntyped(done, current));

  /** Each chapter's pages, as 1-based page numbers. */
  const chapterPages = $derived.by(() => {
    const byChapter = book.chapters.map((): number[] => []);
    pages.forEach((page, index) => byChapter[page.chapterIndex]?.push(index + 1));
    return byChapter;
  });

  const open = new SvelteSet<number>();
  let dialog: 'none' | 'reset' | 'info' = $state('none');
  let described = $state(false);
  let description: HTMLParagraphElement | undefined = $state();
  let clamped = $state(false);

  // Opening a book moves focus to its title, so a screen reader starts on the new screen.
  let heading: HTMLHeadingElement | undefined = $state();
  $effect(() => {
    heading?.focus({ preventScroll: true });
  });

  $effect(() => {
    if (!description || described) return;
    clamped = description.scrollHeight > description.clientHeight + 1;
  });

  function startChapter(numbers: readonly number[]) {
    const [first] = numbers;
    if (first === undefined) return;
    const next = numbers.find((page) => !done[page - 1]);
    onpage(next ?? first);
  }

  function toggle(chapter: number) {
    if (open.has(chapter)) open.delete(chapter);
    else open.add(chapter);
  }

  const added = $derived(
    new Date(book.addedAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
  );
</script>

<svelte:window
  onkeydown={(event: KeyboardEvent) => {
    // An open dialog takes Escape itself; its state updates only after the close event.
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (event.target instanceof Element && event.target.closest('dialog')) return;
    event.preventDefault();
    onback();
  }}
/>

<div class="book">
  <nav>
    <button type="button" class="back" onclick={onback}>
      <ArrowLeft size={16} aria-hidden="true" /> Library
    </button>
  </nav>

  <header>
    <div class="cover">
      <Cover title={book.title} author={book.author} src={cover} />
    </div>
    <div class="about">
      <h1 tabindex="-1" bind:this={heading}>{book.title}</h1>
      {#if book.author}<p class="author">{book.author}</p>{/if}
      <dl class="stats">
        <div>
          <dt>Average</dt>
          <dd>
            {#if average}
              {formatWpm(average.wpm)} wpm · {formatAccuracy(average.accuracy)}
            {:else}
              No pages yet
            {/if}
          </dd>
        </div>
        <div>
          <dt>Chapters</dt>
          <dd>{chaptersTyped} / {included}</dd>
        </div>
        <div>
          <dt>Pages</dt>
          <dd>{pagesTyped} / {pages.length}</dd>
        </div>
      </dl>
      <div class="meter">
        <progress max="100" value={percent} aria-label="Book typed">{percent}%</progress>
        <span>{percent}%</span>
      </div>
      {#if book.description}
        <p class={['description', { described }]} bind:this={description}>{book.description}</p>
        {#if clamped}
          <button type="button" class="link" onclick={() => (described = !described)}>
            {described ? 'Less' : 'More'}
          </button>
        {/if}
      {/if}
      <div class="actions">
        <button
          type="button"
          class="primary"
          disabled={pages.length === 0}
          onclick={() => {
            onpage(resume);
          }}
        >
          {pagesTyped === 0 && started.size === 0 ? 'Start typing' : 'Continue'}
          <span class="where">Page {resume}</span>
        </button>
        <button
          type="button"
          class="secondary"
          disabled={typed.length === 0 && started.size === 0}
          onclick={() => (dialog = 'reset')}
        >
          <RotateCcw size={15} aria-hidden="true" /> Reset progress
        </button>
        <button type="button" class="secondary" onclick={() => (dialog = 'info')}>
          <Info size={15} aria-hidden="true" /> Book info
        </button>
      </div>
    </div>
  </header>

  <section aria-labelledby="chapters-heading">
    <h2 id="chapters-heading">Chapters</h2>
    <ol class="chapters" role="list">
      {#each book.chapters as chapter, index (index)}
        {const numbers = $derived(chapterPages[index] ?? [])}
        {const typedHere = $derived(numbers.filter((page) => done[page - 1]).length)}
        {const expanded = $derived(open.has(index))}
        <li class={['chapter', { skipped: chapter.skipped }]}>
          <div class="row">
            <button
              type="button"
              class="expand"
              aria-label={`${expanded ? 'Hide' : 'Show'} pages of ${chapter.title}`}
              aria-expanded={expanded}
              disabled={chapter.skipped || numbers.length === 0}
              onclick={() => {
                toggle(index);
              }}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              class="start"
              disabled={chapter.skipped || numbers.length === 0}
              onclick={() => {
                startChapter(numbers);
              }}
            >
              <span class="name">{chapter.title}</span>
              <span class="count">
                {#if chapter.skipped}
                  Skipped
                {:else}
                  {typedHere} of {numbers.length} {numbers.length === 1 ? 'page' : 'pages'}
                {/if}
              </span>
            </button>
            {#if !chapter.skipped}
              <span class="bar" aria-hidden="true">
                <span style:width="{numbers.length ? (typedHere / numbers.length) * 100 : 0}%"
                ></span>
              </span>
            {/if}
            <button
              type="button"
              class="skip"
              aria-label={`${chapter.skipped ? 'Include' : 'Skip'} ${chapter.title}`}
              onclick={() => {
                open.delete(index);
                onskip(index, !chapter.skipped);
              }}
            >
              {chapter.skipped ? 'Include' : 'Skip'}
            </button>
          </div>
          {#if expanded && !chapter.skipped}
            <ol class="grid" role="list" aria-label={`Pages of ${chapter.title}`}>
              {#each numbers as page (page)}
                {const state = $derived(
                  page === resume ? 'current' : done[page - 1] ? 'done' : 'new',
                )}
                <li>
                  <button
                    type="button"
                    class={[state, { started: started.has(page) && !done[page - 1] }]}
                    aria-label={`Page ${String(page)}${state === 'done' ? ', typed' : state === 'current' ? ', current' : ''}${started.has(page) && !done[page - 1] ? ', started' : ''}`}
                    aria-current={state === 'current' ? 'page' : undefined}
                    onclick={() => {
                      onpage(page);
                    }}
                  >
                    {page}
                  </button>
                </li>
              {/each}
            </ol>
          {/if}
        </li>
      {/each}
    </ol>
  </section>
</div>

<Dialog title="Reset progress?" open={dialog === 'reset'} onclose={() => (dialog = 'none')}>
  <p>
    “{book.title}” will start again from page 1. Pages you’ve typed stay in your statistics.
  </p>
  {#snippet actions()}
    <button type="submit" class="quiet">Cancel</button>
    <button
      type="submit"
      onclick={() => {
        onreset();
      }}
    >
      Reset progress
    </button>
  {/snippet}
</Dialog>

<Dialog title="Book info" open={dialog === 'info'} onclose={() => (dialog = 'none')}>
  <dl class="info">
    <dt>File</dt>
    <dd>{book.sourcePath ?? book.sourceName}</dd>
    <dt>Format</dt>
    <dd>{book.format.toUpperCase()}</dd>
    <dt>Added</dt>
    <dd>{added}</dd>
    {#if book.language}
      <dt>Language</dt>
      <dd>{book.language}</dd>
    {/if}
    {#if book.sourceUrl && source}
      {const url = $derived(book.sourceUrl)}
      <dt>Source</dt>
      <dd>
        <button
          type="button"
          class="link"
          title={url}
          onclick={() => {
            onlink(url);
          }}
        >
          {source.name}
        </button>
        {#if source.note}<span class="note">{source.note}</span>{/if}
      </dd>
    {/if}
  </dl>
</Dialog>

<style>
  .book {
    display: grid;
    /* Not as wide as the longest chapter name, which is cut short with an ellipsis instead. */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    max-width: 880px;
    margin: 0 auto;
    padding: var(--space-4) var(--space-6) var(--space-8);
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    font: inherit;
  }

  button:disabled {
    cursor: default;
  }

  .back {
    padding: var(--space-1) var(--space-2);
    margin-left: calc(-1 * var(--space-2));
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .back:hover {
    color: var(--color-ink);
  }

  header {
    display: grid;
    grid-template-columns: 168px 1fr;
    gap: var(--space-6);
    align-items: start;
  }

  .about {
    display: grid;
    gap: var(--space-3);
    min-width: 0;
  }

  h1:focus {
    outline: none;
  }

  h1 {
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  .author {
    margin-top: calc(-1 * var(--space-2));
    color: var(--color-text-secondary);
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-6);
    margin: var(--space-2) 0 0;
  }

  dt {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  dd {
    margin: 0;
    font-weight: 600;
  }

  .meter {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  progress {
    flex: 1;
    max-width: 360px;
    height: 6px;
    border: 0;
    border-radius: 3px;
    overflow: hidden;
    appearance: none;
    background: var(--color-surface-sunken);
  }

  progress::-webkit-progress-bar {
    background: var(--color-surface-sunken);
  }

  progress::-webkit-progress-value {
    background: var(--color-accent);
  }

  progress::-moz-progress-bar {
    background: var(--color-accent);
  }

  .description {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    max-width: 62ch;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .description.described {
    display: block;
  }

  .link {
    justify-self: start;
    padding: 0;
    margin-top: calc(-1 * var(--space-2));
    color: var(--color-accent);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .primary,
  .secondary {
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .primary {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }

  .where {
    font-weight: 400;
    opacity: 0.85;
  }

  .secondary {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  .secondary:disabled,
  .primary:disabled {
    opacity: 0.5;
  }

  h2 {
    margin-bottom: var(--space-2);
    font-family: var(--font-display);
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .chapters {
    padding: 0;
    margin: 0;
    border-top: 1px solid var(--color-line);
  }

  .chapter {
    list-style: none;
    border-bottom: 1px solid var(--color-line);
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 48px;
  }

  .expand {
    justify-content: center;
    width: 28px;
    height: 28px;
    color: var(--color-text-secondary);
  }

  .expand :global(svg) {
    transition: transform var(--duration-quick) var(--ease-out);
  }

  .expand[aria-expanded='true'] :global(svg) {
    transform: rotate(90deg);
  }

  .expand:disabled {
    visibility: hidden;
  }

  .start {
    flex: 1;
    min-width: 0;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-2);
    text-align: left;
  }

  .start:not(:disabled):hover .name {
    color: var(--color-accent);
  }

  .name {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    flex: none;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .bar {
    flex: none;
    width: 72px;
    height: 4px;
    border-radius: 2px;
    overflow: hidden;
    background: var(--color-surface-sunken);
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--color-accent);
  }

  .skip {
    flex: none;
    justify-content: center;
    min-width: 64px;
    padding: var(--space-1) var(--space-3);
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .skip:hover {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  .skipped .name {
    color: var(--color-text-secondary);
  }

  .grid {
    display: grid;
    margin: 0;
    grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2) var(--space-4) 38px;
  }

  .grid li {
    list-style: none;
  }

  .grid button {
    justify-content: center;
    width: 100%;
    aspect-ratio: 1;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .grid .new {
    background: var(--color-surface-sunken);
    color: var(--color-text-secondary);
  }

  .grid .done {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }

  .grid .current {
    box-shadow: inset 0 0 0 2px var(--color-accent);
    color: var(--color-accent);
    font-weight: 600;
  }

  /* A page typed part-way: its lower half is filled in. */
  .grid .started {
    background: linear-gradient(
      to top,
      var(--color-accent-soft) 50%,
      var(--color-surface-sunken) 50%
    );
  }

  .grid button:hover {
    box-shadow: inset 0 0 0 1px var(--color-accent);
  }

  .info {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--space-2) var(--space-4);
    margin: 0;
  }

  .info dt {
    font-size: var(--text-sm);
  }

  .info dd {
    font-weight: 400;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .info .link {
    display: inline;
    padding: 0;
    color: var(--color-accent);
    text-decoration: underline;
  }

  .info .note {
    display: block;
    margin-top: var(--space-1);
    color: var(--color-text-secondary);
  }

  @media (max-width: 640px) {
    header {
      grid-template-columns: 112px 1fr;
      gap: var(--space-4);
    }

    .bar {
      display: none;
    }
  }
</style>
