<script lang="ts">
  import { dateOfDay, formatAccuracy, formatWpm, fullDate, shortDate } from './format';
  import type { Point } from './history';
  import LineChart, { type ChartPoint } from './LineChart.svelte';

  interface Props {
    /** Each day's speed and accuracy, oldest first, today last. */
    series: { readonly wpm: readonly Point[]; readonly accuracy: readonly Point[] };
  }

  let { series }: Props = $props();

  const chartPoints = (points: readonly Point[]): ChartPoint[] =>
    points.map((point) => ({
      key: point.day,
      label: fullDate.format(dateOfDay(point.day)),
      value: point.value,
      average: point.average,
    }));
  /** A date under the chart every four weeks, counted back from today. */
  const ticks = $derived(
    series.wpm.flatMap((point, index) =>
      (series.wpm.length - 1 - index) % 28 === 0
        ? [{ index, label: shortDate.format(dateOfDay(point.day)) }]
        : [],
    ),
  );
  const percent = (value: number) => `${String(Math.round(value * 100))}%`;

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
        change: `${signed(formatWpm(Math.abs(speedTrend.change)), Math.round(speedTrend.change))} wpm since ${shortDate.format(dateOfDay(speedTrend.since))}`,
      },
    },
    {
      id: 'accuracy' as const,
      name: 'Accuracy, 7-day average',
      unit: '',
      trend: accuracyTrend && {
        value: formatAccuracy(accuracyTrend.now),
        up: Math.round(accuracyTrend.change * 1000) > 0,
        change: `${signed((Math.abs(accuracyTrend.change) * 100).toFixed(1), Math.round(accuracyTrend.change * 1000))} points since ${shortDate.format(dateOfDay(accuracyTrend.since))}`,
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
          <span class={['metric-change', { up: item.trend.up }]}>{item.trend.change}</span>
        {:else}
          <span class="metric-value">–</span>
        {/if}
      </button>
    {/each}
  </div>
  <div id="trend-chart" role="tabpanel" aria-labelledby="tab-{metric}">
    {#if metric === 'speed'}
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
    {:else}
      <p class="hint">Correct keystrokes ÷ all keystrokes each day; fixed mistakes still count.</p>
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

<style>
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
    background: var(--color-accent-soft);
    box-shadow: inset 0 0 0 1.5px var(--color-accent);
  }

  .metric-name {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .metric-value {
    font-family: var(--font-display);
    font-size: var(--text-xl);
    font-weight: 600;
    font-variant-numeric: lining-nums tabular-nums;
  }

  .metric-value small {
    display: inline;
    margin-left: 0.3em;
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--color-text-secondary);
  }

  .metric-change {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .metric-change.up {
    color: var(--color-accent);
  }
</style>
