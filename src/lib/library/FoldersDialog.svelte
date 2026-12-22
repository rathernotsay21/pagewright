<script lang="ts">
  import Dialog from '../ui/Dialog.svelte';

  interface Props {
    open: boolean;
    folders: readonly string[];
    /** False where folders can't be chosen (the browser preview). */
    canChoose: boolean;
    onadd: () => void;
    onremove: (folder: string) => void;
    onclose: () => void;
  }

  let { open, folders, canChoose, onadd, onremove, onclose }: Props = $props();
</script>

<Dialog title="Library folders" {open} {onclose}>
  <p class="lead">New books in these folders join your library each time Pagewright starts.</p>
  {#if folders.length > 0}
    <ul role="list">
      {#each folders as folder (folder)}
        <li>
          <span class="path" title={folder}>{folder}</span>
          <button
            type="button"
            class="quiet"
            onclick={() => {
              onremove(folder);
            }}
          >
            Stop watching
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="none">No folders yet.</p>
  {/if}
  {#if canChoose}
    <button type="button" class="add" onclick={onadd}>Add folder…</button>
  {/if}
</Dialog>

<style>
  .lead,
  .none {
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  ul {
    display: grid;
    /* Rows stay the list's width, so a long path is cut short with … instead of widening them. */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }

  .path {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: left;
  }

  button {
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-1) var(--space-3);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .quiet {
    flex: none;
    background: transparent;
    color: var(--color-text-secondary);
  }

  .add {
    justify-self: start;
    background: var(--color-accent);
    color: var(--color-on-accent);
  }
</style>
