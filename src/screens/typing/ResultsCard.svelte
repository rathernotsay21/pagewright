<script lang="ts">
  import type { Numbers } from '../../lib/engine/session';
  import { formatAccuracy, formatDuration, formatWpm } from '../../lib/stats/format';

  interface Props {
    numbers: Numbers;
    missedWords: readonly string[];
    hasNext: boolean;
    /** The reader's average in this book, if they've typed pages of it before. */
    average?: { wpm: number; accuracy: number } | undefined;
    doneLabel?: string;
    /** What the numbers are for, read out with them. */
    label?: string;
    oncontinue: () => void;
    /** Practice one missed word; without it the words are only listed. */
    onpractice?: ((word: string) => void) | undefined;
  }

  let {
    numbers,
    missedWords,
    hasNext,
    average,
    doneLabel = 'Back to library',
    label = 'Page results',
    oncontinue,
    onpractice,
  }: Props = $props();

  /** How far a page is from the book average, in words a reader can take in at a glance. */
  function compare(now: number, usual: number, unit: string, scale: number): string {
    const difference = Math.round((now - usual) * scale);
    if (difference === 0) return 'Same as your average';
    return `${String(Math.abs(difference))}${unit} ${difference > 0 ? 'above' : 'below'} your average`;
  }
  let button: HTMLButtonElement | undefined = $state();

  $effect(() => {
    button?.focus({ preventScroll: true });
  });
</script>

<section class="results" aria-label={label}>
  <dl id="result-numbers">
    <div title="Correct characters ÷ 5, per minute of active typing">
      <dt>Speed</dt>
      <dd>{formatWpm(numbers.wpm)} <small>wpm</small></dd>
      {#if average}
        <dd class="compare">{compare(numbers.wpm, average.wpm, ' wpm', 1)}</dd>
      {/if}
    </div>
    <div title="Correct keystrokes ÷ all keystrokes; fixed mistakes still count">
      <dt>Accuracy</dt>
      <dd>{formatAccuracy(numbers.accuracy)}</dd>
      {#if average}
        <dd class="compare">{compare(numbers.accuracy, average.accuracy, ' pts', 100)}</dd>
      {/if}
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
      {#each missedWords.slice(0, 12) as word (word)}
        {#if onpractice}
          <button
            type="button"
            class="word"
            title="Practice “{word}”"
            onclick={() => {
              onpractice(word);
            }}
          >
            {word}
          </button>
        {:else}
          <span class="word">{word}</span>
        {/if}
      {/each}
    </p>
  {/if}
  <!-- Focus lands here as the page ends, so screen readers read the numbers with it. -->
  <button
    type="button"
    class="continue"
    aria-describedby="result-numbers"
    bind:this={button}
    onclick={oncontinue}
  >
    {hasNext ? 'Next page' : doneLabel} <kbd aria-hidden="true">↵</kbd>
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

  .compare {
    margin-top: var(--space-1);
    font-size: var(--text-xs);
    font-weight: 400;
    letter-spacing: 0;
    color: var(--color-text-secondary);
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
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--color-surface-sunken);
    color: var(--color-ink);
    font: inherit;
  }

  button.word:hover,
  button.word:focus-visible {
    background: var(--color-accent-soft);
  }

  .continue {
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
