<script lang="ts">
  import Calendar from './Calendar.svelte';
  import { formatCount, formatMinutes } from './format';
  import type { CalendarDay, Totals } from './history';

  interface Props {
    weeks: readonly (readonly CalendarDay[])[];
    totals: Totals;
    /** Books on the shelf typed to the end. */
    finished: number;
  }

  let { weeks, totals, finished }: Props = $props();

  const practicedDays = $derived(weeks.flat().filter((day) => day.level > 0).length);
</script>

<section class="card" aria-labelledby="calendar">
  <header>
    <h2 id="calendar">Practice calendar</h2>
    <p class="meta">
      {practicedDays}
      {practicedDays === 1 ? 'day' : 'days'} with typing in the past year
    </p>
  </header>
  <Calendar {weeks} />
  <div class="all-time">
    <h3 id="totals" class="visually-hidden">All-time totals</h3>
    <dl class="totals">
      <div title="Correct characters ÷ 5, the standard word">
        <dt>Words typed</dt>
        <dd>{formatCount(totals.words)}</dd>
      </div>
      <div title="Book pages finished, including pages of books you’ve since reset">
        <dt>Pages</dt>
        <dd>{formatCount(totals.pages)}</dd>
      </div>
      <div title="Books on your shelf typed to the end">
        <dt>Books finished</dt>
        <dd>{finished}</dd>
      </div>
      <div title="Active typing time in pages, tests and drills; pauses aren’t counted">
        <dt>Time practiced</dt>
        <dd>{formatMinutes(totals.activeMs)}</dd>
      </div>
    </dl>
  </div>
</section>

<style>
  .all-time {
    margin-top: var(--space-5);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-line);
  }

  .totals {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-4);
    margin: 0;
  }

  .totals > div {
    text-align: center;
  }

  @media (max-width: 760px) {
    .totals {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
