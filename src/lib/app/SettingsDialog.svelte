<script lang="ts">
  import Dialog from '../ui/Dialog.svelte';
  import Toggle from '../ui/Toggle.svelte';
  import type { UpdateState } from './updates.svelte';

  interface Props {
    open: boolean;
    version: string;
    folders: number;
    showStarter: boolean;
    darkMode: boolean;
    /** When the library was last backed up; 0 for never. */
    lastBackupAt: number;
    /** False where the file manager can't be reached (the browser preview). */
    canReveal: boolean;
    /** Whether a restore kept the library it replaced. */
    keptLibrary: boolean;
    /** A backup or restore is under way. */
    busy: boolean;
    /** False where a store keeps the app up to date, so there is nothing to set or check. */
    updatesItself: boolean;
    checkForUpdates: boolean;
    update: UpdateState;
    onclose: () => void;
    onfolders: () => void;
    onstarter: (show: boolean) => void;
    ondarkmode: () => void;
    onbackup: () => void;
    onrestore: () => void;
    onreveal: () => void;
    onswitchback: () => void;
    onresetstats: () => void;
    oncheckforupdates: (on: boolean) => void;
    /** Check now: asks GitHub, even with the daily check off. */
    oncheck: () => void;
    oninstall: () => void;
  }

  let {
    open,
    version,
    folders,
    showStarter,
    darkMode,
    lastBackupAt,
    canReveal,
    keptLibrary,
    busy,
    updatesItself,
    checkForUpdates,
    update,
    onclose,
    onfolders,
    onstarter,
    ondarkmode,
    onbackup,
    onrestore,
    onreveal,
    onswitchback,
    onresetstats,
    oncheckforupdates,
    oncheck,
    oninstall,
  }: Props = $props();

  const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const foldersText = $derived(
    folders === 0
      ? 'None yet. New books in a folder are added at launch.'
      : `${String(folders)} ${folders === 1 ? 'folder' : 'folders'}. New books in them are added at launch.`,
  );
  const lastBackup = $derived(lastBackupAt > 0 ? day.format(lastBackupAt) : 'never');
</script>

<Dialog title="Settings" {open} {onclose} wide>
  <section aria-labelledby="settings-library">
    <h3 id="settings-library">Library</h3>
    <div class="group">
      <div class="row">
        <div class="text">
          <span>Library folders</span>
          <span class="description">{foldersText}</span>
        </div>
        <button type="button" class="quiet" onclick={onfolders}>Edit…</button>
      </div>
      <div class="row">
        <Toggle
          label="Starter shelf"
          description="Show the classics that come with Pagewright."
          checked={showStarter}
          onchange={onstarter}
        />
      </div>
      <div class="row">
        <Toggle
          label="Dark mode"
          description="Terracotta dark around the app. Books open in Ink."
          checked={darkMode}
          onchange={ondarkmode}
        />
      </div>
    </div>
  </section>

  <section aria-labelledby="settings-data">
    <h3 id="settings-data">Your data</h3>
    <div class="group data">
      <div class="text">
        <span>Your books, progress and stats live in one file on this computer.</span>
        <span class="description">Last backup: {lastBackup}</span>
      </div>
      <div class="buttons">
        <button type="button" class="accent" disabled={busy} onclick={onbackup}>Back up…</button>
        <button type="button" class="quiet" disabled={busy} onclick={onrestore}>Restore…</button>
        {#if canReveal}
          <button type="button" class="quiet" onclick={onreveal}>Show data folder</button>
        {/if}
      </div>
      {#if keptLibrary}
        <div class="row split">
          <div class="text">
            <span>Before your last restore</span>
            <span class="description">Your library as it was before you restored a backup.</span>
          </div>
          <button type="button" class="quiet" disabled={busy} onclick={onswitchback}>
            Switch back
          </button>
        </div>
      {/if}
      <div class="row split">
        <div class="text">
          <span>Reset statistics</span>
          <span class="description">Start your stats over. Books and progress stay.</span>
        </div>
        <button type="button" class="quiet danger" disabled={busy} onclick={onresetstats}>
          Reset…
        </button>
      </div>
    </div>
  </section>

  {#if updatesItself}
    <section aria-labelledby="settings-updates">
      <h3 id="settings-updates">Updates</h3>
      <div class="group">
        <div class="row">
          <Toggle
            label="Check for updates"
            description="Once a day, ask GitHub for a newer version. Nothing else is sent."
            checked={checkForUpdates}
            onchange={oncheckforupdates}
          />
        </div>
      </div>
    </section>
  {/if}

  {#snippet actions()}
    <span class="version" role="status">
      {#if !updatesItself}
        {`Pagewright ${version}`}
      {:else if update.kind === 'failed'}
        Couldn’t reach GitHub.
        <button type="button" class="link" onclick={oncheck}>Try again</button>
      {:else}
        {`Pagewright ${version} · `}
        {#if update.kind === 'idle'}
          <button type="button" class="link" onclick={oncheck}>Check now</button>
        {:else if update.kind === 'checking'}
          Checking…
        {:else if update.kind === 'latest'}
          You have the latest version
        {:else if update.kind === 'available'}
          <button type="button" class="link" onclick={oninstall}>
            Install {update.update.version}…
          </button>
        {:else if update.kind === 'downloading'}
          Downloading {update.update.version}…
        {:else}
          Installing {update.update.version}…
        {/if}
      {/if}
    </span>
    <button type="submit">Done</button>
  {/snippet}
</Dialog>

<style>
  section {
    display: grid;
    gap: var(--space-2);
  }

  h3 {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--color-text-secondary);
  }

  .group {
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-4);
  }

  .row + .row {
    border-top: 1px solid var(--color-line);
  }

  .row > :global(label) {
    flex: 1;
  }

  .text {
    display: grid;
    flex: 1;
    gap: 2px;
    font-size: var(--text-md);
  }

  .description {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .data {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
  }

  .data .row {
    padding: var(--space-3) 0 0;
    border-top: 1px solid var(--color-line);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  button[type='button'] {
    flex: none;
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-1) var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 24px;
  }

  button[type='button']:disabled {
    opacity: 0.6;
  }

  .accent {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }

  .quiet {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  .danger {
    color: var(--color-error);
  }

  .version {
    margin-right: auto;
    align-self: center;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  button.link {
    padding: 0;
    background: none;
    color: var(--color-accent);
    line-height: inherit;
  }

  button.link:hover {
    color: var(--color-accent-strong, var(--color-accent));
  }
</style>
