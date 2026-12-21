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
    /** Follows a point's value in the readout. */
    valueName?: string;
  }

  let {
    label,
    points,
    format,
    averageLabel,
    ticks = [],
    step,
    valueName = 'that day',
  }: Props = $props();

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

  /** The day the pointer or arrow keys are on, for the crosshair and its readout. */
  let active: number | undefined = $state();
  const shown = $derived(active === undefined ? undefined : points[active]);

  function onpointermove(event: PointerEvent) {
    const svg = event.currentTarget;
    if (!(svg instanceof SVGSVGElement) || points.length === 0) return;
    const box = svg.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * width;
    const share = (at - left) / (width - left - right);
    active = Math.max(0, Math.min(points.length - 1, Math.round(share * (points.length - 1))));
  }

  function onkeydown(event: KeyboardEvent) {
    const step =
      event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowLeft'
          ? -1
          : event.key === 'End'
            ? 1e6
            : 0;
    const home = event.key === 'Home';
    if (step === 0 && !home) return;
    event.preventDefault();
    const from = active ?? points.length - 1;
    active = home ? 0 : Math.max(0, Math.min(points.length - 1, from + step));
  }
</script>

<figure class="chart">
  <!-- The drawing is a picture to screen readers; arrow keys walk its days, read out below. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg
    viewBox="0 0 {width} {height}"
    role="img"
    aria-label={label}
    tabindex="0"
    {onpointermove}
    onpointerleave={() => {
      active = undefined;
    }}
    onblur={() => {
      active = undefined;
    }}
    {onkeydown}
  >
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
        <circle
          class={['point', { on: index === active }]}
          cx={x(index)}
          cy={y(point.value)}
          r="3"
        />
      {/if}
    {/each}
    {#if active !== undefined && shown}
      <line class="cross" x1={x(active)} x2={x(active)} y1={top} y2={height - bottom} />
      {#if shown.value !== undefined}
        <circle class="point on" cx={x(active)} cy={y(shown.value)} r="4.5" />
      {/if}
      {#if averageLabel && shown.average !== undefined}
        <circle class="average-dot" cx={x(active)} cy={y(shown.average)} r="3.5" />
      {/if}
    {/if}
  </svg>
  {#if active !== undefined && shown}
    <div
      class={['readout', { flip: x(active) > width * 0.7 }]}
      style:left="{(x(active) / width) * 100}%"
      role="status"
    >
      <span class="readout-date">{shown.label}</span>
      {#if shown.value !== undefined}
        <span class="readout-row">
          <span class="key point-key" aria-hidden="true"></span><strong>
            {format(shown.value)}
          </strong>
          {valueName}
        </span>
      {:else}
        <span class="readout-row">No typing</span>
      {/if}
      {#if averageLabel && shown.average !== undefined}
        <span class="readout-row">
          <span class="key average-key" aria-hidden="true"></span><strong>
            {format(shown.average)}
          </strong>
          {averageLabel.toLowerCase()}
        </span>
      {/if}
    </div>
  {/if}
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
    position: relative;
    margin: 0;
  }

  svg:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-accent);
    outline-offset: 4px;
    border-radius: var(--radius-sm);
  }

  .cross {
    stroke: var(--color-text-secondary);
    stroke-width: 1;
    stroke-dasharray: 2 3;
  }

  .point.on {
    opacity: 1;
    stroke: var(--color-surface);
    stroke-width: 2;
  }

  .average-dot {
    fill: var(--color-accent-strong, var(--color-ink));
    stroke: var(--color-surface);
    stroke-width: 2;
  }

  .readout {
    position: absolute;
    top: 0;
    display: grid;
    gap: 2px;
    margin-left: 12px;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 6px 18px var(--color-shadow);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    white-space: nowrap;
    pointer-events: none;
  }

  .readout.flip {
    margin-left: 0;
    transform: translateX(calc(-100% - 12px));
  }

  .readout-date {
    color: var(--color-text-secondary);
  }

  .readout-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .readout strong {
    font-size: var(--text-sm);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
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
    fill: var(--color-heat-2, var(--color-accent));
    opacity: 0.7;
  }

  .average {
    fill: none;
    stroke: var(--color-accent-strong, var(--color-ink));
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
    background: var(--color-heat-2, var(--color-accent));
    opacity: 0.8;
  }

  .average-key {
    width: 14px;
    height: 2px;
    margin-left: var(--space-2);
    background: var(--color-accent-strong, var(--color-ink));
  }
</style>
