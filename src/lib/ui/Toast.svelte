<script lang="ts">
  interface Props {
    message: string;
    /** A button beside the message, such as Undo. */
    action?: { readonly label: string; readonly run: () => void } | undefined;
  }

  let { message, action }: Props = $props();
</script>

<div class="toast" role="status">
  <span>{message}</span>
  {#if action}
    <button type="button" onclick={action.run}>{action.label}</button>
  {/if}
</div>

<style>
  /* The same bar as the Library's Undo after removing a book. */
  .toast {
    position: fixed;
    bottom: var(--space-5);
    left: 50%;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-height: 32px;
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-ink);
    color: var(--color-page);
    font-size: var(--text-sm);
    box-shadow: 0 8px 24px var(--color-shadow);
    transform: translateX(-50%);
  }

  .toast:not(:has(button)) {
    padding-right: var(--space-4);
  }

  .toast button {
    padding: var(--space-1) var(--space-3);
    border: 0;
    background: transparent;
    color: var(--color-page);
    font: inherit;
    text-decoration: underline;
  }
</style>
