<script lang="ts">
  import type { ChosenBackup } from '../platform/types';
  import Dialog from '../ui/Dialog.svelte';

  interface Props {
    /** The backup picked, or undefined while the dialog is closed. */
    backup: ChosenBackup | undefined;
    /** Books on the shelf now, which the backup replaces; undefined if they can't be read. */
    books: number | undefined;
    onrestore: (backup: ChosenBackup) => void;
    onclose: () => void;
  }

  let { backup, books, onrestore, onclose }: Props = $props();

  const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const count = (n: number, one: string, many: string) =>
    `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const holds = $derived(
    backup
      ? [
          backup.summary.madeAt === null ? undefined : day.format(backup.summary.madeAt),
          count(backup.summary.books, 'book', 'books'),
          count(backup.summary.pagesTyped, 'page typed', 'pages typed'),
        ]
          .filter((part) => part !== undefined)
          .join(' · ')
      : '',
  );
</script>

<Dialog title="Restore this backup?" open={backup !== undefined} {onclose}>
  <div class="file">
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M7 3h10l5 5v17H7z" />
      <path d="M17 3v5h5M11 14h7M11 18h7" />
    </svg>
    <div>
      <p class="name">{backup?.name}</p>
      <p class="holds">{holds}</p>
    </div>
  </div>
  {#if books === undefined}
    <p>
      It replaces the library you have now, which Pagewright can’t read. That file is kept in the
      data folder under another name.
    </p>
  {:else}
    <p>
      It replaces the library you have now ({count(books, 'book', 'books')}). Pagewright keeps a
      copy of it, and Settings can switch back.
    </p>
  {/if}
  {#snippet actions()}
    <button type="submit" class="quiet">Cancel</button>
    <button
      type="submit"
      onclick={() => {
        if (backup) onrestore(backup);
      }}
    >
      Restore
    </button>
  {/snippet}
</Dialog>

<style>
  p {
    font-size: var(--text-md);
    line-height: 1.5;
  }

  .file {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
  }

  .file > div {
    min-width: 0;
  }

  svg {
    flex: none;
    fill: none;
    stroke: var(--color-accent);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  .name {
    font-family: 'JetBrains Mono', monospace;
    font-size: var(--text-xs);
    overflow-wrap: anywhere;
  }

  .holds {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }
</style>
