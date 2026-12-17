<script lang="ts">
  interface Props {
    onresume: () => void;
    onrestart: () => void;
    onback: () => void;
  }

  let { onresume, onrestart, onback }: Props = $props();
  let resume: HTMLButtonElement | undefined = $state();

  $effect(() => {
    resume?.focus({ preventScroll: true });
  });
</script>

<div
  class="card"
  role="dialog"
  aria-label="Paused"
  tabindex="-1"
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onresume();
    }
  }}
>
  <h2>Paused</h2>
  <p>The clock is stopped. Your place is kept.</p>
  <div class="actions">
    <button type="button" class="plain" onclick={onback}>Library</button>
    <button type="button" class="plain" onclick={onrestart}>Restart page</button>
    <button type="button" bind:this={resume} onclick={onresume}>Resume</button>
  </div>
</div>

<style>
  .card {
    position: absolute;
    top: 30%;
    left: 50%;
    z-index: 5;
    display: grid;
    gap: var(--space-3);
    width: 340px;
    padding: var(--space-5);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 12px 40px var(--color-shadow);
    transform: translateX(-50%);
    animation: appear var(--duration-panel) var(--ease-out);
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  p {
    font-size: var(--text-md);
    color: var(--color-text-secondary);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  button {
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-1) var(--space-3);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 24px;
  }

  button.plain {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
    font-weight: 500;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
