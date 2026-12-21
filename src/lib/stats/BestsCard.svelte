<script lang="ts">
  import type { BookSummary } from '../library/types';
  import { formatAccuracy, formatWpm, fullDate } from './format';
  import type { Bests } from './history';

  interface Props {
    bests: Bests;
    books: readonly BookSummary[];
  }

  let { bests, books }: Props = $props();

  const testName = (seconds: number) =>
    seconds < 60 ? `${String(seconds)}-second test` : `${String(seconds / 60)}-minute test`;
  const titleOf = (id: number) => books.find((book) => book.id === id)?.title;
  const bookBests = $derived(
    [...bests.books]
      .flatMap(([id, best]) => {
        const title = titleOf(id);
        return title ? [{ id, title, best }] : [];
      })
      .sort((a, b) => b.best.wpm - a.best.wpm),
  );
</script>

<section class="card" aria-labelledby="bests">
  <header>
    <h2 id="bests">Personal bests</h2>
  </header>
  <p class="hint">
    Pages shorter than 200 characters, like a chapter’s last lines, aren’t counted.
  </p>
  <dl class="bests">
    {#if bests.page}
      <div>
        <dt>Fastest page</dt>
        <dd>
          {formatWpm(bests.page.wpm)} <small class="unit">wpm</small>
          <small>{fullDate.format(bests.page.finishedAt)}</small>
        </dd>
      </div>
    {/if}
    {#if bests.accuracy}
      <div>
        <dt>Most accurate page</dt>
        <dd>
          {formatAccuracy(bests.accuracy.accuracy)}
          <small>{fullDate.format(bests.accuracy.finishedAt)}</small>
        </dd>
      </div>
    {/if}
    {#each [...bests.tests].sort(([a], [b]) => a - b) as [seconds, best] (seconds)}
      <div>
        <dt>Best {testName(seconds)}</dt>
        <dd>
          {formatWpm(best.wpm)} <small class="unit">wpm</small>
          <small>{fullDate.format(best.finishedAt)}</small>
        </dd>
      </div>
    {/each}
  </dl>
  {#if bookBests.length > 0}
    <table class="books">
      <caption class="visually-hidden">Fastest page in each book</caption>
      <thead>
        <tr><th scope="col">Book</th><th scope="col">Fastest page</th></tr>
      </thead>
      <tbody>
        {#each bookBests as row (row.id)}
          <tr>
            <td>{row.title}</td>
            <td>{formatWpm(row.best.wpm)} wpm</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>

<style>
  .bests {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-5) var(--space-4);
    margin: 0;
  }

  dd small {
    display: block;
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    font-weight: 400;
    color: var(--color-text-secondary);
  }

  /* A space before the unit keeps "61 wpm" one phrase for screen readers. */
  dd small.unit {
    display: inline;
    margin-left: 0.05em;
    font-size: var(--text-sm);
  }

  .books {
    width: 100%;
    margin-top: var(--space-5);
    border-collapse: collapse;
    font-size: var(--text-sm);
  }

  .books th {
    padding: var(--space-1) 0;
    font-size: var(--text-xs);
    font-weight: 400;
    text-align: left;
    color: var(--color-text-secondary);
  }

  .books td {
    padding: var(--space-2) 0;
    border-top: 1px solid var(--color-line);
    font-variant-numeric: tabular-nums;
  }

  .books th:last-child,
  .books td:last-child {
    text-align: right;
  }

  @media (max-width: 760px) {
    .bests {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
