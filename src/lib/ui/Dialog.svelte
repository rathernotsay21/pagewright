<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    open: boolean;
    onclose: () => void;
    children: Snippet;
  }

  let { title, open, onclose, children }: Props = $props();
  let dialog: HTMLDialogElement | undefined = $state();

  // The native dialog element brings focus trapping, Esc to close and the top layer.
  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  aria-label={title}
  {onclose}
  onclick={(event) => {
    if (event.target === dialog) onclose();
  }}
>
  <div class="body">
    <h2>{title}</h2>
    {@render children()}
    <form method="dialog">
      <button type="submit">Done</button>
    </form>
  </div>
</dialog>

<style>
  dialog {
    width: min(440px, calc(100vw - var(--space-7)));
    padding: 0;
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    color: var(--color-ink);
    box-shadow: 0 12px 40px var(--color-shadow);
  }

  dialog[open] {
    animation: rise var(--duration-panel) var(--ease-out);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 18%);
  }

  .body {
    display: grid;
    gap: var(--space-4);
    padding: var(--space-5);
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  form {
    display: flex;
    justify-content: flex-end;
  }

  button {
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-1) var(--space-4);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 24px;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
</style>
