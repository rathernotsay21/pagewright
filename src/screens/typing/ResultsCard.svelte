<script lang="ts">
  import type { Numbers } from '../../lib/engine/session';
  import { formatAccuracy, formatDuration, formatWpm } from '../../lib/stats/format';

  interface Props {
    numbers: Numbers;
    missedWords: readonly string[];
    hasNext: boolean;
    oncontinue: () => void;
  }

  let { numbers, missedWords, hasNext, oncontinue }: Props = $props();
  let button: HTMLButtonElement | undefined = $state();

  $effect(() => {
    button?.focus({ preventScroll: true });
  });
</script>

<section class="results" aria-label="Page results">
  <dl>
    <div title="Correct characters ÷ 5, per minute of active typing">
      <dt>Speed</dt>
      <dd>{formatWpm(numbers.wpm)} <small>wpm</small></dd>
    </div>
    <div title="Correct keystrokes ÷ all keystrokes; fixed mistakes still count">
      <dt>Accuracy</dt>
      <dd>{formatAccuracy(numbers.accuracy)}</dd>
    </div>
    <div title="Active typing time; pauses aren’t counted">
      <dt>Time</dt>
      <dd>{formatDuration(numbers.activeMs)}</dd>
    </div>
    <div title="Keys that didn’t match, including ones you fixed">
      <dt>Mistakes</dt>
      <dd>{numbers.mistakes}</dd>
    </div>
  </dl>
  {#if missedWords.length}
    <p class="missed">
      <span>Missed</span>
      {#each missedWords.slice(0, 12) as word (word)}<span class="word">{word}</span>{/each}
    </p>
  {/if}
  <button type="button" bind:this={button} onclick={oncontinue}>
    {hasNext ? 'Next page' : 'Back to library'} <kbd>↵</kbd>
  </button>
</section>

<style>
  .results {
    display: grid;
    gap: var(--space-4);
    max-width: var(--reading-measure);
    margin: var(--space-6) auto 0;
    padding: var(--space-5);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: 0 0 0 1px var(--color-line);
    animation: rise var(--duration-panel) var(--ease-out);
  }

  dl {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-4);
    margin: 0;
  }

  dt {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  dd {
    margin: 0;
    font-size: var(--text-2xl);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  small {
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--color-text-secondary);
  }

  .missed {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: baseline;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .word {
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  button {
    justify-self: end;
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-4);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  kbd {
    font: inherit;
    opacity: 0.8;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
</style>
