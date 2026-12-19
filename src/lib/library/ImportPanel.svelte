<script lang="ts">
  import type { AddOutcome } from './add';
  import type { ImportProgress } from './shelf.svelte';

  interface Props {
    progress: ImportProgress | undefined;
    outcomes: readonly AddOutcome[];
    ondismiss: () => void;
  }

  let { progress, outcomes, ondismiss }: Props = $props();

  const added = $derived(outcomes.filter((outcome) => outcome.kind === 'added').length);
  const existing = $derived(outcomes.filter((outcome) => outcome.kind === 'existing'));
  const problems = $derived(
    outcomes.flatMap((outcome) => (outcome.kind === 'problem' ? [outcome.reason] : [])),
  );

  const books = (count: number) => (count === 1 ? '1 book' : `${String(count)} books`);

  /** How long a finished import with nothing wrong stays on screen. */
  const closeAfter = 4000;

  // The pointer or keyboard focus on the panel holds it open, so it never
  // vanishes while someone is reading it or reaching for Done.
  let hovered = $state(false);
  let focused = $state(false);

  // A clean import closes itself. One with problems waits for Done, so the
  // reasons can be read.
  $effect(() => {
    if (progress || outcomes.length === 0 || problems.length > 0 || hovered || focused) return;
    const timer = setTimeout(ondismiss, closeAfter);
    return () => {
      clearTimeout(timer);
    };
  });
</script>

<section
  class="panel"
  aria-label="Adding books"
  onpointerenter={() => (hovered = true)}
  onpointerleave={() => (hovered = false)}
  onfocusin={() => (focused = true)}
  onfocusout={() => (focused = false)}
>
  {#if progress}
    <div class="running" role="status">
      <p>
        Adding {progress.done + 1 > progress.total ? progress.total : progress.done + 1} of {progress.total}{#if progress.current}<span
            class="name"
          >
            · {progress.current}
          </span>{/if}
      </p>
      <div
        class="bar"
        role="progressbar"
        aria-label="Books added"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.done}
      >
        <span style:width={`${String((progress.done / progress.total) * 100)}%`}></span>
      </div>
    </div>
  {/if}
  {#if outcomes.length > 0}
    <div class="done" role={progress ? undefined : 'status'}>
      {#if added > 0}<p>Added {books(added)}.</p>{/if}
      {#if existing.length > 0}
        <p>
          {existing.length === 1
            ? `“${existing[0]?.name ?? ''}” is already on your shelf.`
            : `${books(existing.length)} were already on your shelf.`}
        </p>
      {/if}
      {#if problems.length > 0}
        <ul class="problems">
          {#each problems as reason, index (index)}
            <li>{reason}</li>
          {/each}
        </ul>
      {/if}
      {#if !progress}
        <button type="button" onclick={ondismiss}>Done</button>
      {/if}
    </div>
  {/if}
</section>

<style>
  .panel {
    position: fixed;
    right: var(--space-5);
    bottom: var(--space-5);
    z-index: 5;
    display: grid;
    gap: var(--space-3);
    width: min(360px, calc(100vw - var(--space-7)));
    max-height: min(60vh, 420px);
    overflow: auto;
    padding: var(--space-4);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: 0 12px 32px var(--color-shadow);
    font-size: var(--text-sm);
  }

  .running {
    display: grid;
    gap: var(--space-2);
  }

  .running p {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .name {
    color: var(--color-text-secondary);
  }

  .bar {
    height: 4px;
    border-radius: 2px;
    background: var(--color-surface-sunken);
    overflow: hidden;
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--color-accent);
    transition: width var(--duration-quick) var(--ease-out);
  }

  .done {
    display: grid;
    gap: var(--space-2);
  }

  .problems {
    display: grid;
    gap: var(--space-2);
    padding-left: var(--space-4);
    color: var(--color-text-secondary);
  }

  button {
    justify-self: end;
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-1) var(--space-3);
    background: var(--color-surface-sunken);
    color: var(--color-ink);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
