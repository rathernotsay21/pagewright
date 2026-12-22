<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    open: boolean;
    onclose: () => void;
    children: Snippet;
    /** Buttons in place of Done; each one closes the dialog. */
    actions?: Snippet;
    /** Room for rows with a description and a control, as in Settings. */
    wide?: boolean;
    /**
     * The children lay out the whole window, buttons included. A click outside doesn't close it:
     * selecting text can end there.
     */
    page?: boolean;
  }

  let { title, open, onclose, children, actions, wide = false, page = false }: Props = $props();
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
  class={{ wide, sheet: page }}
  aria-label={title}
  oncancel={onclose}
  onclose={() => {
    // Esc and the buttons report the close as it happens. The native close event comes
    // later, after a key may already have opened the dialog again, so it only catches a
    // close nothing reported.
    if (open && dialog && !dialog.open) onclose();
  }}
  onclick={(event) => {
    if (event.target === dialog && !page) onclose();
  }}
>
  <!-- Built as the dialog opens. WebKitGTK leaves labels and named sections that were in a closed
       dialog out of its accessibility tree for good, so Orca would say nothing inside. -->
  {#if open && page}
    <h2 class="visually-hidden">{title}</h2>
    {@render children()}
  {:else if open}
    <div class="body">
      <h2>{title}</h2>
      {@render children()}
      <form method="dialog" onsubmit={onclose}>
        {#if actions}
          {@render actions()}
        {:else}
          <button type="submit">Done</button>
        {/if}
      </form>
    </div>
  {/if}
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

  dialog.wide {
    width: min(520px, calc(100vw - var(--space-7)));
  }

  dialog.sheet {
    width: min(680px, calc(100vw - var(--space-7)));
    overflow: hidden;
  }

  /* A click on its blank space focuses the dialog itself, which needs no ring. */
  dialog:focus {
    outline: none;
  }

  dialog[open] {
    animation: rise var(--duration-panel) var(--ease-out);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 18%);
  }

  .body {
    display: grid;
    /* One column held to the dialog's width: without minmax, a long unbroken line (a folder path)
       stretches the column past the edge and the dialog scrolls sideways. */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    padding: var(--space-5);
  }

  h2 {
    font-family: var(--font-display);
    font-size: var(--text-lg);
    font-weight: 600;
  }

  form {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  form :global(button) {
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-1) var(--space-4);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 24px;
  }

  form :global(button.quiet) {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
</style>
