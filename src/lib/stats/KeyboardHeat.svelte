<script lang="ts">
  import { formatCount } from './format';
  import { fewestAttempts, keyboardRows, type KeyHeat } from './weak';

  interface Props {
    heat: ReadonlyMap<string, KeyHeat>;
  }

  let { heat }: Props = $props();

  /** The worst key sets the top of the scale, so differences show even when all are good. */
  const worst = $derived(Math.max(0.05, ...[...heat.values()].map((key) => key.missRate ?? 0)));

  /** How far along the heat ramp a key sits, 0 to 100. */
  function share(key: KeyHeat | undefined): number | undefined {
    if (key?.missRate === undefined) return undefined;
    return Math.round((key.missRate / worst) * 100);
  }

  function shade(key: KeyHeat | undefined): string | undefined {
    const amount = share(key);
    if (amount === undefined) return undefined;
    return `color-mix(in srgb, var(--color-heat-4, var(--color-error)) ${String(amount)}%, var(--color-surface))`;
  }

  /** The keys missed most, in words, for screen readers and keyboards, which can't point at keys. */
  const summary = $derived.by(() => {
    const top = [...heat.entries()]
      .filter(
        (entry): entry is [string, KeyHeat & { missRate: number }] =>
          entry[1].missRate !== undefined && entry[1].missRate > 0,
      )
      .sort((a, b) => b[1].missRate - a[1].missRate)
      .slice(0, 5)
      .map(
        ([name, key]) =>
          `${name === 'space' ? 'Space' : name.toUpperCase()} ${(key.missRate * 100).toFixed(1)}%`,
      );
    return top.length > 0 ? `. Missed most: ${top.join(', ')}` : '';
  });

  function describe(name: string, key: KeyHeat | undefined): string {
    const label = name === 'space' ? 'Space' : name;
    if (!key || key.missRate === undefined) {
      return `${label}: fewer than ${String(fewestAttempts)} presses so far`;
    }
    const percent = (key.missRate * 100).toFixed(1);
    return `${label}: ${percent}% missed (${formatCount(key.misses)} of ${formatCount(key.attempts)} presses)`;
  }
</script>

<div
  class="keyboard"
  role="img"
  aria-label="Keyboard shaded by how often each key is missed{summary}"
>
  {#each keyboardRows as row, index (index)}
    <div class="row" style:padding-left="{[0, 0.75, 1.1, 1.6, 4][index] ?? 0}em">
      {#each row as name (name)}
        {const key = $derived(heat.get(name))}
        <span
          class={[
            'key',
            {
              space: name === 'space',
              unknown: key?.missRate === undefined,
              hot: (share(key) ?? 0) >= 70,
            },
          ]}
          style:background={shade(key)}
          title={describe(name, key)}
        >
          {name === 'space' ? '' : name}
        </span>
      {/each}
    </div>
  {/each}
  <p class="scale">
    <span>Fewer misses</span>
    <span class="ramp" aria-hidden="true"></span>
    <span>More</span>
  </p>
</div>

<style>
  .keyboard {
    display: grid;
    gap: 4px;
    font-size: var(--text-sm);
  }

  .row {
    display: flex;
    gap: 4px;
  }

  .key {
    display: grid;
    place-items: center;
    width: 2.2em;
    height: 2.2em;
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    box-shadow: inset 0 0 0 1px var(--color-line);
    color: var(--color-ink);
    text-transform: uppercase;
  }

  .key.hot {
    box-shadow: none;
    color: var(--color-heat-text, var(--color-ink));
    font-weight: 600;
  }

  .key.unknown {
    background: var(--color-surface-sunken);
    color: var(--color-text-secondary);
  }

  .key.space {
    width: 14em;
  }

  .scale {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .ramp {
    width: 80px;
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(
      to right,
      var(--color-surface),
      var(--color-heat-4, var(--color-error))
    );
    box-shadow: inset 0 0 0 1px var(--color-line);
  }
</style>
