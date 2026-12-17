<script lang="ts">
  import AboutDialog from './lib/app/AboutDialog.svelte';
  import ShortcutsDialog from './lib/app/ShortcutsDialog.svelte';
  import Toolbar from './lib/app/Toolbar.svelte';
  import type { Command, Section } from './lib/app/commands';
  import {
    resolveTheme,
    serializeSetting,
    stepReadingSize,
    type SettingKey,
    type Settings,
  } from './lib/app/settings';
  import { matchShortcut } from './lib/app/shortcuts';
  import type { Platform } from './lib/platform/types';
  import Classics from './screens/Classics.svelte';
  import Library from './screens/Library.svelte';
  import Recent from './screens/Recent.svelte';
  import Test from './screens/Test.svelte';

  interface Props {
    platform: Platform;
    initialSettings: Settings;
    storageProblem: string | undefined;
  }

  let { platform, initialSettings, storageProblem }: Props = $props();

  // svelte-ignore state_referenced_locally
  let settings = $state(initialSettings);
  // svelte-ignore state_referenced_locally
  let notice = $state(storageProblem);
  let section: Section = $state('library');
  let dialog: 'none' | 'about' | 'shortcuts' = $state('none');
  let systemPrefersDark = $state(matchMedia('(prefers-color-scheme: dark)').matches);

  const theme = $derived(resolveTheme(settings.theme, systemPrefersDark));

  $effect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const onchange = () => (systemPrefersDark = query.matches);
    query.addEventListener('change', onchange);
    return () => {
      query.removeEventListener('change', onchange);
    };
  });

  $effect(() => {
    const root = document.documentElement;
    root.dataset['theme'] = theme;
    root.dataset['os'] = platform.os;
    root.style.setProperty('--reading-size', `${settings.readingSize}px`);
  });

  $effect(() => {
    const stop = platform.onMenuCommand(run);
    return () => {
      void stop.then((unlisten) => {
        unlisten();
      });
    };
  });

  async function update<K extends SettingKey>(key: K, value: Settings[K]) {
    settings = { ...settings, [key]: value };
    const saved = await platform.saveSetting(key, serializeSetting(value));
    if (!saved.ok) notice = 'Pagewright couldn’t save that change. It will last until you quit.';
  }

  function run(command: Command) {
    switch (command) {
      case 'show-library':
        section = 'library';
        break;
      case 'show-recent':
        section = 'recent';
        break;
      case 'show-classics':
        section = 'classics';
        break;
      case 'show-test':
        section = 'test';
        break;
      case 'text-bigger':
      case 'text-smaller':
      case 'text-reset':
        void update('readingSize', stepReadingSize(settings.readingSize, readingStep[command]));
        break;
      case 'toggle-fullscreen':
        void platform.toggleFullscreen();
        break;
      case 'show-shortcuts':
        dialog = 'shortcuts';
        break;
      case 'show-about':
        dialog = 'about';
        break;
      case 'quit':
        void platform.quit();
        break;
    }
  }

  const readingStep = {
    'text-bigger': 'bigger',
    'text-smaller': 'smaller',
    'text-reset': 'reset',
  } as const;

  function onkeydown(event: KeyboardEvent) {
    if (!platform.pageShortcuts || event.repeat) return;
    const command = matchShortcut(event, platform.os);
    if (command === undefined) return;
    event.preventDefault();
    run(command);
  }
</script>

<svelte:window {onkeydown} />

<div class="app">
  <Toolbar
    os={platform.os}
    menuBar={platform.menuBar}
    {section}
    onsection={(next: Section) => (section = next)}
    oncommand={run}
  />
  {#if notice}
    <p class="notice" role="status">{notice}</p>
  {/if}
  <main>
    {#if section === 'library'}
      <Library />
    {:else if section === 'recent'}
      <Recent />
    {:else if section === 'classics'}
      <Classics />
    {:else}
      <Test />
    {/if}
  </main>
</div>

<AboutDialog
  version={platform.version}
  open={dialog === 'about'}
  onclose={() => (dialog = 'none')}
/>
<ShortcutsDialog os={platform.os} open={dialog === 'shortcuts'} onclose={() => (dialog = 'none')} />

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  main {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .notice {
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--color-line);
    background: var(--color-surface-sunken);
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    text-align: center;
  }
</style>
