<script lang="ts">
  export interface ChartPoint {
    readonly key: string;
    /** Shown in the tooltip: a date, or a date and test length. */
    readonly label: string;
    readonly value: number | undefined;
    readonly average?: number | undefined;
  }

  interface Props {
    /** Read out in place of the drawing. */
    label: string;
    points: readonly ChartPoint[];
    format: (value: number) => string;
    /** What the faint line is, for its legend; leave out to draw no average. */
    averageLabel?: string | undefined;
    /** Labels under the chart, at point indexes. */
    ticks?: readonly { readonly index: number; readonly label: string }[];
    /** Rounds the scale out to steps of this size. */
    step: number;
  }

  let { label, points, format, averageLabel, ticks = [], step }: Props = $props();

  const width = 640;
  const height = 168;
  const left = 36;
  const right = 8;
  const top = 10;
  const bottom = 22;

  const values = $derived(
    points.flatMap((point) => [point.value, point.average]).filter((v) => v !== undefined),
  );
  const low = $derived(Math.floor(Math.min(...values, Infinity) / step) * step);
  const high = $derived(
    Math.max(low + step, Math.ceil(Math.max(...values, -Infinity) / step) * step),
  );
  const grid = $derived([low, (low + high) / 2, high]);

  const x = (index: number) =>
    left + (points.length <= 1 ? 0.5 : index / (points.length - 1)) * (width - left - right);
  const y = (value: number) => top + (1 - (value - low) / (high - low)) * (height - top - bottom);

  /** The average as one line, broken where there is none. */
  const averagePath = $derived.by(() => {
    let path = '';
    let drawing = false;
    points.forEach((point, index) => {
      if (point.average === undefined) {
        drawing = false;
        return;
      }
      path += `${drawing ? 'L' : 'M'}${x(index).toFixed(1)} ${y(point.average).toFixed(1)}`;
      drawing = true;
    });
    return path;
  });
</script>

<figure class="chart">
  <svg viewBox="0 0 {width} {height}" role="img" aria-label={label}>
    {#each grid as value (value)}
      <line class="grid" x1={left} x2={width - right} y1={y(value)} y2={y(value)} />
      <text class="axis" x={left - 6} y={y(value) + 4} text-anchor="end">{format(value)}</text>
    {/each}
    {#each ticks as tick (tick.index)}
      <text class="axis" x={x(tick.index)} y={height - 6} text-anchor="middle">{tick.label}</text>
    {/each}
    {#if averageLabel}
      <path class="average" d={averagePath} />
    {/if}
    {#each points as point, index (point.key)}
      {#if point.value !== undefined}
        <circle class="point" cx={x(index)} cy={y(point.value)} r="3">
          <title>
            {point.label}: {format(point.value)}{point.average !== undefined && averageLabel
              ? ` (${averageLabel.toLowerCase()} ${format(point.average)})`
              : ''}
          </title>
        </circle>
      {/if}
    {/each}
  </svg>
  {#if averageLabel}
    <figcaption>
      <span class="key point-key" aria-hidden="true"></span> Each day
      <span class="key average-key" aria-hidden="true"></span>
      {averageLabel}
    </figcaption>
  {/if}
</figure>

<style>
  .chart {
    margin: 0;
  }

  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .grid {
    stroke: var(--color-line);
    stroke-width: 1;
  }

  .axis {
    fill: var(--color-text-secondary);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  .point {
    fill: var(--color-accent);
    opacity: 0.45;
  }

  .point:hover {
    opacity: 1;
  }

  .average {
    fill: none;
    stroke: var(--color-ink);
    stroke-width: 2;
    stroke-linejoin: round;
  }

  figcaption {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-1);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .key {
    display: inline-block;
  }

  .point-key {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-accent);
    opacity: 0.6;
  }

  .average-key {
    width: 14px;
    height: 2px;
    margin-left: var(--space-2);
    background: var(--color-ink);
  }
</style>
