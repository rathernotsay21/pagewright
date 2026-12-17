<script lang="ts">
  import EmptyState from '../lib/ui/EmptyState.svelte';

  interface Props {
    onsample: () => void;
  }

  let { onsample }: Props = $props();
</script>

<EmptyState message="Your books will appear here as a shelf of covers.">
  {#snippet action()}
    <button type="button" onclick={onsample}>Type a sample page</button>
  {/snippet}
</EmptyState>

<style>
  button {
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-4);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
