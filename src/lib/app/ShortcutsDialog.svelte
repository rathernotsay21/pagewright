<script lang="ts">
  import Dialog from '../ui/Dialog.svelte';
  import { commandLabels } from './commands';
  import { describeShortcut, shortcutsFor } from './shortcuts';
  import type { OS } from '../platform/types';

  interface Props {
    os: OS;
    open: boolean;
    onclose: () => void;
  }

  let { os, open, onclose }: Props = $props();
  const shortcuts = $derived(shortcutsFor(os));
</script>

<Dialog title="Keyboard shortcuts" {open} {onclose}>
  <dl>
    {#each shortcuts as shortcut (shortcut.command)}
      <dt>{commandLabels[shortcut.command]}</dt>
      <dd><kbd>{describeShortcut(shortcut, os)}</kbd></dd>
    {/each}
  </dl>
</Dialog>

<style>
  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-2) var(--space-5);
    margin: 0;
  }

  dd {
    margin: 0;
    text-align: end;
  }

  kbd {
    font: inherit;
    color: var(--color-text-secondary);
  }
</style>
