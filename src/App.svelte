<script lang="ts">
  import AboutDialog from './lib/app/AboutDialog.svelte';
  import ShortcutsDialog from './lib/app/ShortcutsDialog.svelte';
  import Toolbar from './lib/app/Toolbar.svelte';
  import type { Command, Section } from './lib/app/commands';
  import {
    readingFonts,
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
  import Typing from './screens/typing/Typing.svelte';
  import { samplePages } from './lib/sample';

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
  /** What fills the window: the sections, or a page being typed (`attempt` restarts it). */
  let view: { kind: 'sections' } | { kind: 'typing'; page: number; attempt: number } = $state({
    kind: 'sections',
  });
  let fullscreen = $state(false);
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
    root.style.setProperty('--font-reading', readingFonts[settings.readingFont].family);
  });

  $effect(() => {
    const stop = platform.onMenuCommand(run);
    return () => {
      void stop.then((unlisten) => {
        unlisten();
      });
    };
  });

  $effect(() => {
    const stop = platform.onFullscreenChange((value) => (fullscreen = value));
    return () => {
      void stop.then((unlisten) => {
        unlisten();
      });
    };
  });

  function showPage(page: number) {
    if (page < 1 || page > samplePages.length) return;
    view = { kind: 'typing', page, attempt: 0 };
  }

  function showSection(next: Section) {
    section = next;
    view = { kind: 'sections' };
  }

  async function update<K extends SettingKey>(key: K, value: Settings[K]) {
    settings = { ...settings, [key]: value };
    const saved = await platform.saveSetting(key, serializeSetting(value));
    if (!saved.ok) notice = 'Pagewright couldn’t save that change. It will last until you quit.';
  }

  function run(command: Command) {
    switch (command) {
      case 'show-library':
        showSection('library');
        break;
      case 'show-recent':
        showSection('recent');
        break;
      case 'show-classics':
        showSection('classics');
        break;
      case 'show-test':
        showSection('test');
        break;
      case 'text-bigger':
      case 'text-smaller':
      case 'text-reset':
        void update('readingSize', stepReadingSize(settings.readingSize, readingStep[command]));
        break;
      case 'toggle-fullscreen':
        void platform.toggleFullscreen();
        break;
      case 'previous-page':
        if (view.kind === 'typing') showPage(view.page - 1);
        break;
      case 'next-page':
        if (view.kind === 'typing') showPage(view.page + 1);
        break;
      case 'restart-page':
        if (view.kind === 'typing') view = { ...view, attempt: view.attempt + 1 };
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
  {#if view.kind === 'sections'}
    <Toolbar
      os={platform.os}
      menuBar={platform.menuBar}
      {section}
      onsection={showSection}
      oncommand={run}
    />
  {/if}
  {#if notice}
    <p class="notice" role="status">{notice}</p>
  {/if}
  <main>
    {#if view.kind === 'typing'}
      {@const page = samplePages[view.page - 1]}
      {#if page}
        {#key `${String(view.page)}-${String(view.attempt)}`}
          <Typing
            source={page}
            chapter={page.chapter}
            page={view.page}
            pages={samplePages.length}
            {settings}
            {fullscreen}
            onsetting={update}
            onpage={showPage}
            onrestart={() => {
              run('restart-page');
            }}
            onexit={() => {
              showSection('library');
            }}
          />
        {/key}
      {/if}
    {:else if section === 'library'}
      <Library
        onsample={() => {
          showPage(1);
        }}
      />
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

  main:has(:global(.typing)) {
    overflow: hidden;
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
