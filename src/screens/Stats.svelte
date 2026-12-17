<script lang="ts">
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import { dailyGoals } from '../lib/app/settings';
  import type { BookSummary } from '../lib/library/types';
  import { achievements } from '../lib/stats/achievements';
  import Badge from '../lib/stats/Badge.svelte';
  import Calendar from '../lib/stats/Calendar.svelte';
  import { formatAccuracy, formatCount, formatMinutes, formatWpm } from '../lib/stats/format';
  import {
    bestsOf,
    byDay,
    calendarOf,
    dailySeries,
    levelOf,
    streaksOf,
    totalsOf,
    type Point,
  } from '../lib/stats/history';
  import KeyboardHeat from '../lib/stats/KeyboardHeat.svelte';
  import LineChart, { type ChartPoint } from '../lib/stats/LineChart.svelte';
  import type { Earned, Typed, WeakSpots } from '../lib/stats/types';
  import { keyHeat, slowestPairs } from '../lib/stats/weak';
  import EmptyState from '../lib/ui/EmptyState.svelte';
  import IconButton from '../lib/ui/IconButton.svelte';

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
  const totals = $derived(totalsOf(history ?? []));
  const level = $derived(levelOf(totals.correct));
  const series = $derived(dailySeries(days, now, 90));
  const calendar = $derived(calendarOf(days, now));
  const bests = $derived(bestsOf(history ?? []));
  const finished = $derived(books.filter((book) => book.progress >= 1).length);
  const heat = $derived(weak ? keyHeat(weak) : new Map());
  const pairs = $derived(weak ? slowestPairs(weak) : []);
  const earnedAt = $derived(new Map(earned.map((entry) => [entry.id, entry.earnedAt])));

  const dateOf = (day: string) => {
    const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
    return new Date(year, month - 1, date, 12);
  };
  const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  const fullDate = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const chartPoints = (points: readonly Point[]): ChartPoint[] =>
    points.map((point) => ({
      key: point.day,
      label: fullDate.format(dateOf(point.day)),
      value: point.value,
      average: point.average,
    }));
  /** A date under the chart every four weeks, counted back from today. */
  const ticks = $derived(
    series.wpm.flatMap((point, index) =>
      (series.wpm.length - 1 - index) % 28 === 0
        ? [{ index, label: shortDate.format(dateOf(point.day)) }]
        : [],
    ),
  );

  const percent = (value: number) => `${String(Math.round(value * 100))}%`;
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
  const pagesWord = (count: number) => (count === 1 ? 'page' : 'pages');
</script>

{#if history && history.length === 0}
  <EmptyState
    message="Finish a page or take a typing test, and your speed, streaks and weak spots will show here."
  />
{:else if history}
  <div class="stats">
    <section class="top" aria-label="Today">
      <div class="panel goal">
        <h2>Daily goal</h2>
        <p class="big">
          {Math.min(streaks.today, goal)} <span class="of">of {goal} {pagesWord(goal)}</span>
        </p>
        <div class="goal-bar" aria-hidden="true">
          <span style:width="{Math.min(1, streaks.today / goal) * 100}%"></span>
        </div>
        <div class="stepper">
          <span>Pages a day</span>
          <IconButton
            label="Fewer pages a day"
            disabled={goal <= dailyGoals.min}
            onclick={() => {
              ongoal(goal - 1);
            }}
          >
            <Minus size={15} strokeWidth={2} />
          </IconButton>
          <span class="goal-value">{goal}</span>
          <IconButton
            label="More pages a day"
            disabled={goal >= dailyGoals.max}
            onclick={() => {
              ongoal(goal + 1);
            }}
          >
            <Plus size={15} strokeWidth={2} />
          </IconButton>
        </div>
      </div>
      <div
        class="panel"
        title="Days in a row you met your daily goal, in your local time. Today counts once you meet it; until midnight the streak isn’t broken."
      >
        <h2>Streak</h2>
        <p class="big">
          {streaks.current} <span class="of">{streaks.current === 1 ? 'day' : 'days'}</span>
        </p>
        <p class="note">Best: {streaks.best} {streaks.best === 1 ? 'day' : 'days'}</p>
      </div>
      <div
        class="panel"
        title="Levels come from correct characters typed. Each level asks a little more than the last."
      >
        <h2>Level</h2>
        <p class="big">{level.level}</p>
        <div class="goal-bar" aria-hidden="true">
          <span style:width="{((totals.correct - level.from) / (level.to - level.from)) * 100}%"
          ></span>
        </div>
        <p class="note">
          {formatCount(level.to - totals.correct)} characters to level {level.level + 1}
        </p>
      </div>
    </section>

    <section aria-labelledby="totals">
      <h2 id="totals">Totals</h2>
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
    </section>

    <section aria-labelledby="speed">
      <h2 id="speed">Speed, last 90 days</h2>
      <p class="hint">
        Words per minute each day, weighted by time typed, with the average of the 7 days up to each
        day.
      </p>
      <LineChart
        label="Words per minute each day for the last 90 days"
        points={chartPoints(series.wpm)}
        format={formatWpm}
        averageLabel="7-day average"
        {ticks}
        step={10}
      />
    </section>

    <section aria-labelledby="accuracy">
      <h2 id="accuracy">Accuracy, last 90 days</h2>
      <p class="hint">Correct keystrokes ÷ all keystrokes each day; fixed mistakes still count.</p>
      <LineChart
        label="Accuracy each day for the last 90 days"
        points={chartPoints(series.accuracy)}
        format={percent}
        averageLabel="7-day average"
        {ticks}
        step={0.02}
      />
    </section>

    <section aria-labelledby="calendar">
      <h2 id="calendar">Practice calendar</h2>
      <Calendar weeks={calendar} />
    </section>

    <section aria-labelledby="bests">
      <h2 id="bests">Personal bests</h2>
      <p class="hint">
        Pages shorter than 200 characters, like a chapter’s last lines, aren’t counted.
      </p>
      <dl class="bests">
        {#if bests.page}
          <div>
            <dt>Fastest page</dt>
            <dd>
              {formatWpm(bests.page.wpm)} wpm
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
              {formatWpm(best.wpm)} wpm <small>{fullDate.format(best.finishedAt)}</small>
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

    <section aria-labelledby="weak">
      <h2 id="weak">Weak spots</h2>
      <p class="hint">From every page, test and drill. Point at a key for its numbers.</p>
      <KeyboardHeat {heat} />
      <div class="lists">
        <div>
          <h3>Slowest letter pairs</h3>
          {#if pairs.length === 0}
            <p class="hint">Type a few more pages to see these.</p>
          {:else}
            <ol class="pairs">
              {#each pairs as pair (pair.pair)}
                <li
                  title="Average time from the first letter to the second, over {pair.attempts} times typed"
                >
                  <span class="pair">{pair.pair}</span>
                  <span class="ms">{Math.round(pair.averageMs)} ms</span>
                </li>
              {/each}
            </ol>
          {/if}
        </div>
        <div>
          <h3>Most-missed words</h3>
          {#if !weak || weak.words.length === 0}
            <p class="hint">Words you miss will collect here.</p>
          {:else}
            <p class="words">
              {#each weak.words.slice(0, 16) as word (word.word)}
                <button
                  type="button"
                  class="word"
                  title="Missed {word.misses} {word.misses === 1
                    ? 'time'
                    : 'times'}. Click to practice it."
                  onclick={() => {
                    onpractice(word.word);
                  }}
                >
                  {word.word}
                </button>
              {/each}
            </p>
            <button type="button" class="primary" onclick={ondrill}>Practice weak words</button>
            <p class="hint">A one-minute drill of the words you miss, from your own books.</p>
          {/if}
        </div>
      </div>
    </section>

    <section aria-labelledby="achievements">
      <h2 id="achievements">Achievements</h2>
      <ul class="badges">
        {#each achievements as achievement (achievement.id)}
          {@const at = earnedAt.get(achievement.id)}
          <li class:locked={at === undefined}>
            <Badge id={achievement.id} earned={at !== undefined} />
            <div>
              <p class="badge-title">{achievement.title}</p>
              <p class="note">
                {achievement.how}
                {#if at !== undefined}<br />Earned {fullDate.format(at)}{/if}
              </p>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  </div>
{/if}

<style>
  .stats {
    display: grid;
    gap: var(--space-7);
    max-width: 880px;
    margin: 0 auto;
    padding: var(--space-5) var(--space-6) var(--space-8);
  }

  h2 {
    margin: 0 0 var(--space-2);
    font-size: var(--text-md);
    font-weight: 600;
  }

  h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .hint,
  .note {
    margin: 0 0 var(--space-3);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .note {
    margin: var(--space-1) 0 0;
  }

  .top {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-4);
  }

  .panel {
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: 0 0 0 1px var(--color-line);
  }

  .panel h2 {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .big {
    margin: 0;
    font-size: var(--text-2xl);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .of {
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--color-text-secondary);
  }

  .goal-bar {
    height: 4px;
    margin-top: var(--space-2);
    border-radius: 2px;
    background: var(--color-surface-sunken);
    overflow: hidden;
  }

  .goal-bar span {
    display: block;
    height: 100%;
    background: var(--color-accent);
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin-top: var(--space-2);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .stepper > span:first-child {
    margin-right: auto;
  }

  .goal-value {
    min-width: 2ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
  }

  .totals,
  .bests {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-4);
    margin: 0;
  }

  .bests {
    grid-template-columns: repeat(3, 1fr);
  }

  dt {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  dd {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  dd small {
    display: block;
    font-size: var(--text-xs);
    font-weight: 400;
    color: var(--color-text-secondary);
  }

  .books {
    width: 100%;
    margin-top: var(--space-4);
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

  .lists {
    display: grid;
    grid-template-columns: 1fr 2fr;
    gap: var(--space-6);
    margin-top: var(--space-5);
  }

  .pairs {
    padding: 0;
    margin: 0;
  }

  .pairs li {
    display: flex;
    justify-content: space-between;
    padding: var(--space-1) 0;
    border-bottom: 1px solid var(--color-line);
    list-style: none;
    font-size: var(--text-sm);
  }

  .pair {
    font-weight: 600;
  }

  .ms {
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0 0 var(--space-4);
  }

  .word {
    padding: 2px var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--color-surface-sunken);
    color: var(--color-ink);
    font: inherit;
    font-size: var(--text-sm);
  }

  .word:hover,
  .word:focus-visible {
    background: var(--color-accent-soft);
  }

  .lists .hint:last-child {
    margin-top: var(--space-2);
  }

  .badges {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--space-4) var(--space-5);
    padding: 0;
    margin: 0;
  }

  .badges li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    list-style: none;
  }

  .badge-title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .locked .badge-title {
    color: var(--color-text-secondary);
  }

  .primary {
    padding: var(--space-2) var(--space-4);
    border: 0;
    border-radius: var(--radius-md);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  @media (max-width: 720px) {
    .top,
    .lists,
    .badges {
      grid-template-columns: 1fr;
    }

    .totals,
    .bests {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
