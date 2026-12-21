<script lang="ts">
  import type { BookSummary } from '../lib/library/types';
  import AchievementsCard from '../lib/stats/AchievementsCard.svelte';
  import BestsCard from '../lib/stats/BestsCard.svelte';
  import CalendarCard from '../lib/stats/CalendarCard.svelte';
  import {
    bestsOf,
    byDay,
    calendarOf,
    dailySeries,
    streaksOf,
    totalsOf,
  } from '../lib/stats/history';
  import TodayTiles from '../lib/stats/TodayTiles.svelte';
  import TrendCard from '../lib/stats/TrendCard.svelte';
  import type { Earned, Typed, WeakSpots } from '../lib/stats/types';
  import WeakSpotsCard from '../lib/stats/WeakSpotsCard.svelte';
  import EmptyState from '../lib/ui/EmptyState.svelte';

  interface Props {
    /** Undefined while loading. */
    history: readonly Typed[] | undefined;
    weak: WeakSpots | undefined;
    earned: readonly Earned[];
    books: readonly BookSummary[];
    goal: number;
    ongoal: (goal: number) => void;
    ondrill: () => void;
    onpractice: (word: string) => void;
  }

  let { history, weak, earned, books, goal, ongoal, ondrill, onpractice }: Props = $props();

  const now = Date.now();
  const days = $derived(byDay(history ?? []));
  const streaks = $derived(streaksOf(days, goal, now));
  const calendar = $derived(calendarOf(days, now));
  const totals = $derived(totalsOf(history ?? []));
  const series = $derived(dailySeries(days, now, 90));
  const bests = $derived(bestsOf(history ?? []));
  const finished = $derived(books.filter((book) => book.progress >= 1).length);
</script>

{#if history && history.length === 0}
  <EmptyState
    message="Finish a page or take a typing test, and your speed, streaks and weak spots will show here."
  />
{:else if history}
  <div class="stats-screen">
    <CalendarCard weeks={calendar} {totals} {finished} />
    <TodayTiles {days} {streaks} {goal} {now} {weak} {ongoal} {ondrill} {onpractice} />
    <AchievementsCard {history} {earned} {books} currentStreak={streaks.current} />
    <WeakSpotsCard {weak} />
    <TrendCard {series} />
    <BestsCard {bests} {books} />
  </div>
{/if}

<style>
  .stats-screen {
    display: grid;
    gap: var(--space-4);
    max-width: 880px;
    margin: 0 auto;
    padding: var(--space-5) var(--space-6) var(--space-8);
  }

  /*
   * What the cards share. Class rules sit in :where() so each card's own styles win; element
   * rules have just enough weight to win over base.css's plain h2 and h3 margins.
   */

  :where(.stats-screen) :global(.card) {
    padding: var(--space-5);
    border-radius: 14px;
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 12px 28px -20px var(--color-shadow);
  }

  :where(.stats-screen) :global(.card > header) {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
    margin-bottom: var(--space-3);
  }

  :global(.stats-screen h2) {
    margin: 0 0 var(--space-2);
    font-family: var(--font-display);
    font-size: var(--text-lg);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  :global(.stats-screen .card > header h2) {
    margin: 0;
  }

  :global(.stats-screen h3) {
    margin: 0 0 var(--space-2);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  :where(.stats-screen) :global(.meta) {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  :where(.stats-screen) :global(:is(.hint, .note)) {
    margin: 0 0 var(--space-3);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  :where(.stats-screen) :global(.note) {
    margin: var(--space-1) 0 0;
  }

  :where(.stats-screen) :global(.bar) {
    height: 6px;
    margin: var(--space-2) 0;
    border-radius: 3px;
    background: var(--color-surface-sunken);
    overflow: hidden;
  }

  :where(.stats-screen) :global(.bar span) {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--color-accent);
  }

  :global(.stats-screen dt) {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  :global(.stats-screen dd) {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-xl);
    font-weight: 600;
    font-variant-numeric: lining-nums tabular-nums;
  }
</style>
