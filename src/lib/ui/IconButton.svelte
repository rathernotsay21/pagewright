<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    label: string;
    children: Snippet;
  }

  let { label, children, ...rest }: Props = $props();
</script>

<button type="button" aria-label={label} title={label} {...rest}>
  {@render children()}
</button>

<style>
  button {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-text-secondary);
    transition: background-color var(--duration-quick) var(--ease-out);
  }

  button:hover,
  button[aria-expanded='true'] {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }
</style>
