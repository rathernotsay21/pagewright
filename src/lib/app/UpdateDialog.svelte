<script lang="ts">
  import type { AvailableUpdate, OS } from '../platform/types';
  import Dialog from '../ui/Dialog.svelte';
  import { changesIn } from './updates.svelte';

  interface Props {
    /** The version to install, or undefined while the dialog is closed. */
    update: AvailableUpdate | undefined;
    os: OS;
    oninstall: () => void;
    onlater: () => void;
    onclose: () => void;
  }

  let { update, os, oninstall, onlater, onclose }: Props = $props();

  const changes = $derived(update ? changesIn(update.notes) : []);
</script>

<Dialog
  title={update ? `Install Pagewright ${update.version}?` : 'Install Pagewright?'}
  open={update !== undefined}
  {onclose}
>
  {#if changes.length > 0}
    <ul aria-label="What’s new">
      {#each changes as change, index (index)}
        <li>{change}</li>
      {/each}
    </ul>
  {/if}
  <p>
    Pagewright restarts to finish. Your place in every book is saved.
    {#if os === 'linux'}
      Your computer asks for your password, as it does for any software.
    {/if}
  </p>
  {#snippet actions()}
    <button type="submit" class="quiet" onclick={onlater}>Later</button>
    <button type="submit" onclick={oninstall}>Install and restart</button>
  {/snippet}
</Dialog>

<style>
  ul {
    display: grid;
    gap: var(--space-1);
    margin: 0;
    padding-left: var(--space-5);
    font-size: var(--text-md);
    line-height: 1.5;
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }
</style>
