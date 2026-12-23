<script lang="ts">
  import type { ChosenBackup, Platform } from '../platform/types';
  import Toast from '../ui/Toast.svelte';
  import FoldersDialog from '../library/FoldersDialog.svelte';
  import AboutDialog from './AboutDialog.svelte';
  import type { LibraryData } from './data.svelte';
  import ResetStatsDialog from './ResetStatsDialog.svelte';
  import RestoreDialog from './RestoreDialog.svelte';
  import type { SettingKey, Settings } from './settings';
  import SettingsDialog from './SettingsDialog.svelte';
  import ShortcutsDialog from './ShortcutsDialog.svelte';
  import UpdateDialog from './UpdateDialog.svelte';
  import type { Updates } from './updates.svelte';
  import type { DialogName } from './view';

  interface Props {
    /** The dialog open now; dialogs that lead to others change it. */
    dialog: DialogName;
    platform: Platform;
    settings: Settings;
    data: LibraryData;
    updates: Updates;
    /** Books on the shelf, for the restore question. */
    books: number | undefined;
    /** A new version may be offered now: not while typing, and not over another note. */
    offering: boolean;
    onsetting: <K extends SettingKey>(key: K, value: Settings[K]) => void;
    ondarkmode: () => void;
    onaddfolder: () => void;
    /** Answers whether to check for new versions. */
    onchooseupdates: (on: boolean) => void;
    /** Statistics were reset. */
    onstatsreset: () => void;
  }

  let {
    dialog = $bindable(),
    platform,
    settings,
    data,
    updates,
    books,
    offering,
    onsetting,
    ondarkmode,
    onaddfolder,
    onchooseupdates,
    onstatsreset,
  }: Props = $props();

  /** Library folders opened from Settings go back to Settings when closed. */
  let foldersFromSettings = false;

  const updateState = $derived(updates.state);
  const offered = $derived(
    offering &&
      updateState.kind === 'available' &&
      updateState.update.version !== settings.dismissedUpdate
      ? updateState.update
      : undefined,
  );

  async function backUp() {
    const at = await data.backUp();
    if (at !== undefined) onsetting('lastBackupAt', at);
  }
</script>

<SettingsDialog
  open={dialog === 'settings'}
  version={platform.version}
  folders={settings.libraryFolders.length}
  showStarter={settings.showStarterShelf}
  darkMode={settings.darkMode}
  lastBackupAt={settings.lastBackupAt}
  canReveal={platform.canReveal}
  keptLibrary={data.keptLibrary}
  busy={data.busy}
  onclose={() => {
    // Closing as another dialog opens in its place leaves that one open.
    if (dialog === 'settings') dialog = 'none';
  }}
  onfolders={() => {
    foldersFromSettings = true;
    dialog = 'folders';
  }}
  onstarter={(show: boolean) => {
    onsetting('showStarterShelf', show);
  }}
  {ondarkmode}
  onbackup={() => void backUp()}
  onrestore={() => {
    void data.choose().then(() => {
      if (data.chosen) dialog = 'none';
    });
  }}
  onreveal={() => void data.revealDataFolder()}
  onswitchback={() => void data.switchBack()}
  onresetstats={() => (dialog = 'reset-stats')}
  updatesItself={platform.updatesItself}
  checkForUpdates={settings.checkForUpdates}
  update={updateState}
  oncheckforupdates={onchooseupdates}
  oncheck={() => void updates.check()}
  oninstall={() => {
    dialog = 'none';
    updates.asking = true;
  }}
/>

<UpdateDialog
  update={updates.asking && updateState.kind === 'available' ? updateState.update : undefined}
  os={platform.os}
  oninstall={() => void updates.install()}
  onclose={() => (updates.asking = false)}
/>

<RestoreDialog
  backup={data.chosen}
  {books}
  onrestore={(backup: ChosenBackup) => void data.restore(backup)}
  onclose={() => (data.chosen = undefined)}
/>

<ResetStatsDialog
  open={dialog === 'reset-stats'}
  onreset={() => {
    void data.resetStats().then((reset) => {
      if (reset) onstatsreset();
    });
  }}
  onbackup={() => void backUp()}
  onclose={() => {
    if (dialog === 'reset-stats') dialog = 'settings';
  }}
/>

{#if updateState.kind === 'downloading'}
  <Toast
    message={`Downloading ${updateState.update.version}…${updateState.percent === null ? '' : ` ${String(updateState.percent)}%`}`}
    progress={updateState.percent}
  />
{:else if updateState.kind === 'installing'}
  <Toast message={`Installing ${updateState.update.version}…`} progress={100} />
{:else if data.note}
  <Toast message={data.note.message} action={data.note.action} />
{:else if offered}
  {const version = $derived(offered.version)}
  <Toast
    message={`${version} is out.`}
    action={{ label: 'Install…', run: () => (updates.asking = true) }}
    onclose={() => {
      onsetting('dismissedUpdate', version);
    }}
  />
{/if}

<FoldersDialog
  open={dialog === 'folders'}
  folders={settings.libraryFolders}
  canChoose={platform.canChooseFolders}
  onadd={onaddfolder}
  onremove={(folder) => {
    onsetting(
      'libraryFolders',
      settings.libraryFolders.filter((other) => other !== folder),
    );
  }}
  onclose={() => {
    if (dialog === 'folders') dialog = foldersFromSettings ? 'settings' : 'none';
    foldersFromSettings = false;
  }}
/>

<AboutDialog
  version={platform.version}
  open={dialog === 'about'}
  onclose={() => (dialog = 'none')}
/>
<ShortcutsDialog os={platform.os} open={dialog === 'shortcuts'} onclose={() => (dialog = 'none')} />
