<script lang="ts">
  import KeyboardHeat from './KeyboardHeat.svelte';
  import type { WeakSpots } from './types';
  import { keyHeat, slowestPairs } from './weak';

  interface Props {
    weak: WeakSpots | undefined;
  }

  let { weak }: Props = $props();

  const heat = $derived(weak ? keyHeat(weak) : new Map());
  const pairs = $derived(weak ? slowestPairs(weak) : []);
  const slowestMs = $derived(Math.max(1, ...pairs.map((pair) => pair.averageMs)));
</script>

<section class="card" aria-labelledby="weak">
  <header>
    <h2 id="weak">Weak spots</h2>
    <p class="meta">From every page, test and drill. Point at a key for its numbers.</p>
  </header>
  <div class="weak-grid">
    <div class="keys">
      <KeyboardHeat {heat} />
    </div>
    <div class="sub">
      <h3>Slowest letter pairs</h3>
      {#if pairs.length === 0}
        <p class="hint">Type a few more pages to see these.</p>
      {:else}
        <ol class="pairs" role="list">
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
  </div>
</section>

<style>
  .weak-grid {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: var(--space-5);
  }

  .keys {
    display: flex;
    justify-content: center;
  }

  .sub {
    display: flex;
    flex-direction: column;
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-page);
    box-shadow: inset 0 0 0 1px var(--color-line);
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
    background: var(--color-surface-sunken);
    overflow: hidden;
  }

  .pair-bar span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--color-heat-3, var(--color-accent));
  }

  .ms {
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  @media (max-width: 760px) {
    .weak-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
