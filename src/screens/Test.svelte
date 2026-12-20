<script lang="ts">
  import { testLengths, type TestLength } from '../lib/app/settings';
  import { formatAccuracy, formatWpm } from '../lib/stats/format';
  import LineChart, { type ChartPoint } from '../lib/stats/LineChart.svelte';
  import type { Typed } from '../lib/stats/types';
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte';

  interface Props {
    /** Tests taken, oldest first; undefined while loading. */
    tests: readonly Typed[] | undefined;
    length: TestLength;
    /** Where passages come from, for the line under the button. */
    source: 'books' | 'sample';
    onlength: (length: TestLength) => void;
    onstart: () => void;
  }

  let { tests, length, source, onlength, onstart }: Props = $props();

  const keys = testLengths.map(String) as `${TestLength}`[];
  const labels: Record<`${TestLength}`, string> = {
    '30': '30 sec',
    '60': '1 min',
    '120': '2 min',
    '300': '5 min',
  };
  const lengthLabel = (seconds: number): string =>
    (labels as Partial<Record<string, string>>)[String(seconds)] ?? `${String(seconds)} sec`;
  const name = (seconds: number) =>
    seconds < 60 ? `${String(seconds)}-second` : `${String(seconds / 60)}-minute`;

  const dated = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

  const these = $derived((tests ?? []).filter((test) => test.detail === length));
  const best = $derived(
    these.reduce<Typed | undefined>((a, b) => (!a || b.wpm > a.wpm ? b : a), undefined),
  );
  const points = $derived(
    these.slice(-60).map((test): ChartPoint => ({
      key: String(test.finishedAt),
      label: dated.format(test.finishedAt),
      value: test.wpm,
    })),
  );
  const ticks = $derived(
    points.length < 2
      ? []
      : [0, points.length - 1].map((index) => ({
          index,
          label: shortDate.format(these.slice(-60)[index]?.finishedAt ?? 0),
        })),
  );
  const latest = $derived([...(tests ?? [])].reverse().slice(0, 8));
</script>

<div class="test">
  <section class="start" aria-label="Start a test">
    <SegmentedControl
      label="Test length"
      options={keys}
      {labels}
      value={String(length) as `${TestLength}`}
      onchange={(value) => {
        onlength(Number(value) as TestLength);
      }}
    />
    <button type="button" class="primary" onclick={onstart}>Start a {name(length)} test</button>
    <p class="hint">
      {source === 'books'
        ? 'A passage from a random book on your shelf. The clock starts with your first key.'
        : 'Add a book to test on passages from it; until then, the sample from Alice’s Adventures in Wonderland. The clock starts with your first key.'}
    </p>
  </section>

  {#if tests && these.length > 0}
    <section aria-labelledby="history">
      <h2 id="history">Your {name(length)} tests</h2>
      <p class="hint">
        Best: {formatWpm(best?.wpm ?? 0)} wpm{points.length > 1
          ? '. Words per minute for each test, oldest on the left.'
          : '.'}
      </p>
      {#if points.length > 1}
        <LineChart
          label="Words per minute in each {name(length)} test"
          {points}
          format={formatWpm}
          {ticks}
          step={10}
          valueName="wpm"
        />
      {/if}
    </section>
  {/if}

  {#if latest.length > 0}
    <section aria-labelledby="latest">
      <h2 id="latest">Latest tests</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Length</th>
            <th scope="col">Speed</th>
            <th scope="col">Accuracy</th>
          </tr>
        </thead>
        <tbody>
          {#each latest as test (test.finishedAt)}
            <tr>
              <td>{dated.format(test.finishedAt)}</td>
              <td>
                {lengthLabel(test.detail)}
              </td>
              <td>{formatWpm(test.wpm)} wpm</td>
              <td>{formatAccuracy(test.accuracy)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}
</div>

<style>
  .test {
    display: grid;
    gap: var(--space-7);
    max-width: 880px;
    margin: 0 auto;
    padding: var(--space-6) var(--space-6) var(--space-8);
  }

  .start {
    display: grid;
    justify-items: center;
    gap: var(--space-4);
    padding: var(--space-6) 0 0;
    text-align: center;
  }

  h2 {
    margin: 0 0 var(--space-2);
    font-family: var(--font-display);
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .hint {
    max-width: 52ch;
    margin: 0 0 var(--space-3);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .primary {
    padding: var(--space-3) var(--space-5);
    border: 0;
    border-radius: var(--radius-md);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-md);
    font-weight: 600;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }

  th {
    padding: var(--space-1) 0;
    font-size: var(--text-xs);
    font-weight: 400;
    text-align: left;
    color: var(--color-text-secondary);
  }

  td {
    padding: var(--space-2) 0;
    border-top: 1px solid var(--color-line);
  }
</style>
