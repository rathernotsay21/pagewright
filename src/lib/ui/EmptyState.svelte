<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    message: string;
    action?: Snippet;
  }

  let { message, action }: Props = $props();
</script>

<div class="empty">
  <p>{message}</p>
  {@render action?.()}
</div>

<style>
  .empty {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--space-4);
    height: 100%;
    padding: var(--space-7);
  }

  p {
    max-width: 32ch;
    font-size: var(--text-lg);
    color: var(--color-text-secondary);
    text-align: center;
    text-wrap: balance;
  }
</style>
