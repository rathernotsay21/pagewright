<script lang="ts">
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import { dailyGoals } from '../lib/app/settings';
  import type { BookSummary } from '../lib/library/types';
  import { achievements, towardEach, type AchievementId } from '../lib/stats/achievements';
  import Badge from '../lib/stats/Badge.svelte';
  import Calendar from '../lib/stats/Calendar.svelte';
  import { formatAccuracy, formatCount, formatMinutes, formatWpm } from '../lib/stats/format';
  import {
    addDays,
    bestsOf,
    byDay,
    dayOf,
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
  const slowestMs = $derived(Math.max(1, ...pairs.map((pair) => pair.averageMs)));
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

  // The last seven days under the streak, today last.
  const narrowDay = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
  const longDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const week = $derived(
    Array.from({ length: 7 }, (_, index) => {
      const day = addDays(dayOf(now), index - 6);
      return {
        day,
        met: (days.get(day)?.pages ?? 0) >= goal,
        today: index === 6,
        letter: narrowDay.format(dateOf(day)),
      };
    }),
  );
  const metThisWeek = $derived(week.filter((day) => day.met).length);

  const earnedCount = $derived(achievements.filter(({ id }) => earnedAt.has(id)).length);
  const furthestBook = $derived(
    books.reduce((most, book) => (book.progress < 1 ? Math.max(most, book.progress) : most), 0),
  );
  const toward = $derived(
    towardEach({ history: history ?? [], furthestBook, currentStreak: streaks.current }),
  );
  function towardText(id: AchievementId, done: number): string {
    switch (id) {
      case 'first-book':
        return `Furthest book ${String(Math.floor(done * 100))}%`;
      case 'streak-7':
        return `${String(done)} of 7 days`;
      case 'streak-30':
        return `${String(done)} of 30 days`;
      case 'pages-100':
        return `${String(done)} of 100 pages`;
      case 'wpm-60':
        return `Best ${String(done)} of 60 wpm`;
      case 'clean-page':
        return `Best ${formatAccuracy(done)} of 98%`;
      default:
        return '';
    }
  }

  const practicedDays = $derived(calendar.flat().filter((day) => day.level > 0).length);

  /** The latest 7-day average, and how far it moved since the first one in the chart. */
  function trendOf(points: readonly Point[]) {
    const averages = points.flatMap((point) =>
      point.average === undefined ? [] : [{ day: point.day, average: point.average }],
    );
    const first = averages[0];
    const last = averages.at(-1);
    if (!first || !last) return undefined;
    return { now: last.average, change: last.average - first.average, since: first.day };
  }
  const speedTrend = $derived(trendOf(series.wpm));
  const accuracyTrend = $derived(trendOf(series.accuracy));
  const signed = (text: string, change: number) =>
    change > 0 ? `+${text}` : change < 0 ? `−${text}` : text;

  type Metric = 'speed' | 'accuracy';
  let metric: Metric = $state('speed');
  const metrics = $derived([
    {
      id: 'speed' as const,
      name: 'Speed, 7-day average',
      unit: ' wpm',
      trend: speedTrend && {
        value: formatWpm(speedTrend.now),
        up: Math.round(speedTrend.change) > 0,
        change: `${signed(formatWpm(Math.abs(speedTrend.change)), Math.round(speedTrend.change))} wpm since ${shortDate.format(dateOf(speedTrend.since))}`,
      },
    },
    {
      id: 'accuracy' as const,
      name: 'Accuracy, 7-day average',
      unit: '',
      trend: accuracyTrend && {
        value: formatAccuracy(accuracyTrend.now),
        up: Math.round(accuracyTrend.change * 1000) > 0,
        change: `${signed((Math.abs(accuracyTrend.change) * 100).toFixed(1), Math.round(accuracyTrend.change * 1000))} points since ${shortDate.format(dateOf(accuracyTrend.since))}`,
      },
    },
  ]);

  function onMetricKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    metric = metric === 'speed' ? 'accuracy' : 'speed';
    const list = (event.currentTarget as HTMLElement).parentElement;
    requestAnimationFrame(() =>
      list?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus(),
    );
  }
</script>

{#if history && history.length === 0}
  <EmptyState
    message="Finish a page or take a typing test, and your speed, streaks and weak spots will show here."
  />
{:else if history}
  <div class="stats">
    <section class="card" aria-labelledby="calendar">
      <header>
        <h2 id="calendar">Practice calendar</h2>
        <p class="meta">
          {practicedDays}
          {practicedDays === 1 ? 'day' : 'days'} with typing in the past year
        </p>
      </header>
      <Calendar weeks={calendar} />
    </section>

    <section class="top" aria-label="Today">
      <div class="card tile goal">
        <h2>Daily goal</h2>
        <p class="big">
          {Math.min(streaks.today, goal)} <span class="of">of {goal} {pagesWord(goal)}</span>
        </p>
        <div class="bar" aria-hidden="true">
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
        class="card tile"
        title="Days in a row you met your daily goal, in your local time. Today counts once you meet it; until midnight the streak isn’t broken."
      >
        <h2>Streak</h2>
        <p class="big">
          {streaks.current} <span class="of">{streaks.current === 1 ? 'day' : 'days'}</span>
        </p>
        <ol class="week" aria-label="Goal met on {metThisWeek} of the last 7 days">
          {#each week as day (day.day)}
            <li
              class:met={day.met}
              class:today={day.today}
              title="{longDay.format(dateOf(day.day))}: {day.met ? 'goal met' : 'goal not met'}"
            >
              <span class="dot" aria-hidden="true"></span>
              <span class="letter" aria-hidden="true">{day.letter}</span>
            </li>
          {/each}
        </ol>
        <p class="note">Best: {streaks.best} {streaks.best === 1 ? 'day' : 'days'}</p>
      </div>
      <div
        class="card tile"
        title="Levels come from correct characters typed. Each level asks a little more than the last."
      >
        <h2>Level</h2>
        <p class="big">{level.level}</p>
        <div class="bar" aria-hidden="true">
          <span style:width="{((totals.correct - level.from) / (level.to - level.from)) * 100}%"
          ></span>
        </div>
        <p class="note">
          {formatCount(level.to - totals.correct)} characters to level {level.level + 1}
        </p>
      </div>
    </section>

    <section class="card" aria-labelledby="totals">
      <h2 id="totals" class="visually-hidden">Totals</h2>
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

    <section class="card" aria-labelledby="achievements">
      <header>
        <h2 id="achievements">Achievements</h2>
        <p class="meta">{earnedCount} of {achievements.length} earned</p>
      </header>
      <ul class="badges">
        {#each achievements as achievement (achievement.id)}
          {@const at = earnedAt.get(achievement.id)}
          {@const progress = at === undefined ? toward[achievement.id] : undefined}
          {@const started = progress !== undefined && progress.done > 0}
          <li class:locked={at === undefined} title={achievement.how}>
            <Badge id={achievement.id} earned={at !== undefined} size={44} />
            <p class="badge-title">{achievement.title}</p>
            <p class="visually-hidden">{achievement.how}</p>
            {#if at !== undefined}
              <p class="badge-note">{fullDate.format(at)}</p>
            {:else if progress && started}
              <div class="bar small" aria-hidden="true">
                <span style:width="{(progress.done / progress.of) * 100}%"></span>
              </div>
              <p class="badge-note">{towardText(achievement.id, progress.done)}</p>
            {:else}
              <p class="badge-note" aria-hidden="true">{achievement.how}</p>
            {/if}
          </li>
        {/each}
      </ul>
    </section>

    <section class="card" aria-labelledby="weak">
      <header>
        <h2 id="weak">Weak spots</h2>
        <p class="meta">From every page, test and drill. Point at a key for its numbers.</p>
      </header>
      <div class="keys">
        <KeyboardHeat {heat} />
      </div>
      <div class="lists">
        <div class="sub">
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
                  <span class="pair-bar" aria-hidden="true">
                    <span style:width="{(pair.averageMs / slowestMs) * 100}%"></span>
                  </span>
                  <span class="ms">{Math.round(pair.averageMs)} ms</span>
                </li>
              {/each}
            </ol>
          {/if}
        </div>
        <div class="sub">
          <h3>Most-missed words</h3>
          {#if !weak || weak.words.length === 0}
            <p class="hint">Words you miss will collect here.</p>
          {:else}
            <ul class="words">
              {#each weak.words.slice(0, 12) as word (word.word)}
                <li>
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
                    {word.word}<span class="misses">
                      <span class="visually-hidden">, missed </span>{word.misses}<span
                        class="visually-hidden"
                      >
                        {word.misses === 1 ? 'time' : 'times'}
                      </span>
                    </span>
                  </button>
                </li>
              {/each}
            </ul>
            <div class="drill">
              <button type="button" class="primary" onclick={ondrill}>Practice weak words</button>
              <p class="hint">A one-minute drill from your own books. Or click a word above.</p>
            </div>
          {/if}
        </div>
      </div>
    </section>

    <section class="card" aria-labelledby="trend">
      <header>
        <h2 id="trend">Last 90 days</h2>
      </header>
      <div class="metrics" role="tablist" aria-label="Chart">
        {#each metrics as item (item.id)}
          <button
            type="button"
            role="tab"
            id="tab-{item.id}"
            aria-selected={metric === item.id}
            aria-controls="trend-chart"
            tabindex={metric === item.id ? 0 : -1}
            onclick={() => {
              metric = item.id;
            }}
            onkeydown={onMetricKey}
          >
            <span class="metric-name">{item.name}</span>
            {#if item.trend}
              <span class="metric-value">{item.trend.value}<small>{item.unit}</small></span>
              <span class="metric-change" class:up={item.trend.up}>{item.trend.change}</span>
            {:else}
              <span class="metric-value">–</span>
            {/if}
          </button>
        {/each}
      </div>
      <div id="trend-chart" role="tabpanel" aria-labelledby="tab-{metric}">
        {#if metric === 'speed'}
          <p class="hint">
            Words per minute each day, weighted by time typed, with the average of the 7 days up to
            each day.
          </p>
          <LineChart
            label="Words per minute each day for the last 90 days"
            points={chartPoints(series.wpm)}
            format={formatWpm}
            averageLabel="7-day average"
            {ticks}
            step={10}
          />
        {:else}
          <p class="hint">
            Correct keystrokes ÷ all keystrokes each day; fixed mistakes still count.
          </p>
          <LineChart
            label="Accuracy each day for the last 90 days"
            points={chartPoints(series.accuracy)}
            format={percent}
            averageLabel="7-day average"
            {ticks}
            step={0.02}
          />
        {/if}
      </div>
    </section>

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
              {formatWpm(bests.page.wpm)}<small class="unit">wpm</small>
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
              {formatWpm(best.wpm)}<small class="unit">wpm</small>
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
  </div>
{/if}

<style>
  .stats {
    display: grid;
    gap: var(--space-4);
    max-width: 880px;
    margin: 0 auto;
    padding: var(--space-5) var(--space-6) var(--space-8);
  }

  .card {
    padding: var(--space-5);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: 0 0 0 1px var(--color-line);
  }

  .card > header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
    margin-bottom: var(--space-3);
  }

  .card > header h2 {
    margin: 0;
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

  .meta {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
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

  /* Today */

  .top {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-4);
  }

  .tile {
    display: flex;
    flex-direction: column;
    padding: var(--space-4);
  }

  .tile h2 {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .tile > :last-child {
    margin-top: auto;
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

  .bar {
    height: 4px;
    margin: var(--space-2) 0;
    border-radius: 2px;
    background: var(--color-surface-sunken);
    overflow: hidden;
  }

  .bar span {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--color-accent);
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--space-1);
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

  .week {
    display: flex;
    justify-content: space-between;
    padding: 0;
    margin: var(--space-2) 0 var(--space-1);
  }

  .week li {
    display: grid;
    justify-items: center;
    gap: 3px;
    list-style: none;
  }

  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--color-surface-sunken);
    box-shadow: inset 0 0 0 1px var(--color-line);
  }

  .met .dot {
    background: var(--color-accent);
    box-shadow: none;
  }

  .today:not(.met) .dot {
    box-shadow: inset 0 0 0 1.5px var(--color-accent);
  }

  .letter {
    font-size: 10px;
    line-height: 1;
    color: var(--color-text-secondary);
  }

  .today .letter {
    font-weight: 600;
    color: var(--color-ink);
  }

  /* Totals and bests */

  .totals,
  .bests {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-4);
    margin: 0;
  }

  .bests {
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-5) var(--space-4);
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

  dd small.unit,
  .metric-value small {
    display: inline;
    margin-left: 0.3em;
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--color-text-secondary);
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

  /* Achievements */

  .badges {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: var(--space-4) var(--space-3);
    padding: 0;
    margin: 0;
  }

  .badges li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-2);
    border-radius: var(--radius-md);
    list-style: none;
    text-align: center;
  }

  .locked :global(.badge) {
    opacity: 0.7;
  }

  .badges .bar {
    width: 72%;
    margin: var(--space-1) 0 0;
  }

  .badge-title {
    margin: var(--space-1) 0 0;
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.25;
  }

  .badge-note {
    margin: 0;
    font-size: var(--text-xs);
    line-height: 1.35;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .locked .badge-title {
    color: var(--color-text-secondary);
  }

  /* Speed and accuracy */

  .metrics {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }

  .metrics button {
    display: grid;
    gap: 2px;
    padding: var(--space-3) var(--space-4);
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--color-line);
    color: var(--color-ink);
    font: inherit;
    text-align: left;
  }

  .metrics button:hover {
    background: var(--color-surface-sunken);
  }

  .metrics button[aria-selected='true'] {
    background: var(--color-surface-sunken);
    box-shadow: inset 0 0 0 2px var(--color-accent);
  }

  .metric-name {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .metric-value {
    font-size: var(--text-xl);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .metric-change {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .metric-change.up {
    color: var(--color-accent);
  }

  /* Weak spots */

  .keys {
    display: flex;
    justify-content: center;
    padding: var(--space-2) 0 var(--space-5);
    font-size: var(--text-md);
  }

  .lists {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-4);
  }

  .sub {
    display: flex;
    flex-direction: column;
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .sub h3 {
    margin-bottom: var(--space-3);
  }

  .pairs {
    display: grid;
    gap: var(--space-2);
    padding: 0;
    margin: 0;
  }

  .pairs li {
    display: grid;
    grid-template-columns: 2.5em 1fr 4.5em;
    align-items: center;
    gap: var(--space-3);
    list-style: none;
    font-size: var(--text-sm);
  }

  .pair {
    font-weight: 600;
  }

  .pair-bar {
    height: 6px;
    border-radius: 3px;
    background: var(--color-surface);
    overflow: hidden;
  }

  .pair-bar span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: color-mix(in srgb, var(--color-error) 70%, var(--color-surface));
  }

  .ms {
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: 0;
    margin: 0;
  }

  .words li {
    list-style: none;
  }

  .word {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-3);
    border: 0;
    border-radius: 999px;
    background: var(--color-surface);
    box-shadow: inset 0 0 0 1px var(--color-line);
    color: var(--color-ink);
    font: inherit;
    font-size: var(--text-sm);
  }

  .word:hover,
  .word:focus-visible {
    background: var(--color-accent-soft);
  }

  .misses {
    min-width: 1.6em;
    padding: 0 var(--space-1);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-error) 22%, var(--color-surface));
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    text-align: center;
    color: var(--color-ink);
  }

  .drill {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin-top: auto;
    padding-top: var(--space-4);
  }

  .drill .hint {
    margin: 0;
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

  @media (max-width: 760px) {
    .top,
    .lists {
      grid-template-columns: 1fr;
    }

    .badges {
      grid-template-columns: repeat(3, 1fr);
    }

    .totals,
    .bests {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
