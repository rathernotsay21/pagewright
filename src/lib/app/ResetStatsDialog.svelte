<script lang="ts">
  import Dialog from '../ui/Dialog.svelte';

  interface Props {
    open: boolean;
    onreset: () => void;
    onbackup: () => void;
    onclose: () => void;
  }

  let { open, onreset, onbackup, onclose }: Props = $props();
</script>

<Dialog title="Reset statistics?" {open} {onclose}>
  <p>
    Your practice calendar, streak, personal bests, weak spots and achievements start over. Books
    and your place in each stay.
  </p>
  <p class="hint">
    Want to keep a copy first?
    <button type="button" class="link" onclick={onbackup}>Back up…</button>
  </p>
  {#snippet actions()}
    <button type="submit" class="quiet">Cancel</button>
    <button type="submit" class="danger" onclick={onreset}>Reset statistics</button>
  {/snippet}
</Dialog>

<style>
  p {
    font-size: var(--text-md);
    line-height: 1.5;
  }

  .hint {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-accent);
    font: inherit;
    font-weight: 600;
  }

  .danger {
    background: var(--color-error);
    color: var(--color-on-accent);
  }
</style>
