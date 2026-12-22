<script lang="ts">
  import { percentOf } from '../lib/library/progress';
  import { minStatsMs, recentBooks } from '../lib/library/recent';
  import type { BookSummary, RecentPage } from '../lib/library/types';
  import { formatAccuracy, formatDuration, formatWpm } from '../lib/stats/format';
  import EmptyState from '../lib/ui/EmptyState.svelte';

  interface Props {
    /** Pages typed, newest first; undefined while they load. */
    pages: readonly RecentPage[] | undefined;
    /** The shelf, for how much of each book is typed. */
    books: readonly BookSummary[];
    onopen: (bookId: number) => void;
  }

  let { pages, books, onopen }: Props = $props();

  const progress = $derived(new Map(books.map((book) => [book.id, percentOf(book.progress)])));

  /* eslint-disable svelte/prefer-svelte-reactivity -- local date arithmetic, not state. */
  const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const dayBefore = (day: number) => {
    const date = new Date(day);
    return date.setDate(date.getDate() - 1);
  };
  /* eslint-enable svelte/prefer-svelte-reactivity */

  function dayName(day: number, today: number): string {
    if (day === today) return 'Today';
    if (day === dayBefore(today)) return 'Yesterday';
    return new Date(day).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: new Date(day).getFullYear() === new Date(today).getFullYear() ? undefined : 'numeric',
    });
  }

  const days = $derived.by(() => {
    const today = startOfDay(Date.now());
    const groups: { name: string; pages: RecentPage[] }[] = [];
    let last: number | undefined;
    for (const page of recentBooks(pages ?? [])) {
      const day = startOfDay(page.finishedAt);
      if (day !== last) groups.push({ name: dayName(day, today), pages: [] });
      groups.at(-1)?.pages.push(page);
      last = day;
    }
    return groups;
  });

  const time = (at: number) =>
    new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
</script>

{#if pages && pages.length === 0}
  <EmptyState message="Books you type will appear here, newest first." />
{:else if pages}
  <div class="recent">
    {#each days as day (day.name)}
      <section aria-label={day.name}>
        <h2>{day.name}</h2>
        <ol role="list">
          {#each day.pages as page (page.bookId)}
            {const percent = $derived(progress.get(page.bookId) ?? 0)}
            <li>
              <button
                type="button"
                onclick={() => {
                  onopen(page.bookId);
                }}
              >
                <span class="when">{time(page.finishedAt)}</span>
                <span class="what">
                  <span class="title">{page.bookTitle}</span>
                  {#if page.chapterTitle && page.chapterTitle !== page.bookTitle}
                    <span class="chapter">{page.chapterTitle}</span>
                  {/if}
                </span>
                <span class="num">
                  {#if page.activeMs < minStatsMs}–{:else}<b>{formatWpm(page.wpm)}</b> wpm{/if}
                </span>
                <span class="num"><b>{formatAccuracy(page.accuracy)}</b></span>
                <span class="num time">{formatDuration(page.activeMs)}</span>
                <span class={['status', { going: percent < 100 }]}>
                  {percent >= 100 ? 'Finished' : `${String(percent)}% typed`}
                </span>
              </button>
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  </div>
{/if}

<style>
  .recent {
    display: grid;
    gap: var(--space-6);
    max-width: 880px;
    margin: 0 auto;
    padding: var(--space-5) var(--space-6) var(--space-8);
  }

  h2 {
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  ol {
    padding: 0;
    margin: 0;
    border-top: 1px solid var(--color-line);
  }

  li {
    list-style: none;
    border-bottom: 1px solid var(--color-line);
  }

  button {
    display: grid;
    grid-template-columns: 72px 1fr auto 48px 48px 88px;
    gap: var(--space-4);
    align-items: center;
    width: 100%;
    min-height: 48px;
    padding: var(--space-2) var(--space-2);
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  button:hover {
    background: var(--color-surface-sunken);
  }

  .when,
  .num {
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .num {
    text-align: right;
  }

  .status {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    text-align: right;
  }

  .status.going {
    color: var(--color-accent);
    font-weight: 600;
  }

  b {
    font-weight: 600;
    color: var(--color-ink);
  }

  .what {
    display: grid;
    min-width: 0;
  }

  .title,
  .chapter {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title {
    font-weight: 500;
  }

  .chapter {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }
</style>
