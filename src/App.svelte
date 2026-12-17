<script lang="ts">
  import { untrack } from 'svelte';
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
  import { Importer } from './lib/import/importer';
  import FoldersDialog from './lib/library/FoldersDialog.svelte';
  import ImportPanel from './lib/library/ImportPanel.svelte';
  import { readingPages, readingTitle, samePlace, type Reading } from './lib/library/reading';
  import { Shelf } from './lib/library/shelf.svelte';
  import type { BookFile } from './lib/platform/types';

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
  /** The book being typed; its pages follow the page-length setting. */
  let reading: Reading | undefined = $state.raw();
  const pageLength = $derived(settings.pageLength);
  const pages = $derived(reading ? readingPages(reading, pageLength) : []);
  let fullscreen = $state(false);
  let dialog: 'none' | 'about' | 'shortcuts' | 'folders' = $state('none');
  let dropping = $state(false);
  let query = $state('');
  let searchField: HTMLInputElement | undefined = $state();

  const importer = new Importer();
  // svelte-ignore state_referenced_locally
  const shelf = new Shelf(platform, (name, bytes) => importer.read(name, bytes));

  // List the shelf, then add new books from library folders and any files opened at launch.
  $effect(() => {
    void shelf.refresh().then(() => scanFolders(untrack(() => settings.libraryFolders)));
    return () => {
      importer.dispose();
    };
  });

  $effect(() => {
    const stop = platform.onFilesDropped({
      hover: (over) => (dropping = over),
      drop: (files) => {
        dropping = false;
        void addBooks(files, 'dropped');
      },
    });
    return () => {
      void stop.then((unlisten) => {
        unlisten();
      });
    };
  });

  $effect(() => {
    const stop = platform.onFilesOpened((files) => void addBooks(files, 'opened'));
    return () => {
      void stop.then((unlisten) => {
        unlisten();
      });
    };
  });

  /**
   * Adds books and shows the library. A single book opened with Pagewright opens for typing,
   * and so does a file that is already on the shelf.
   */
  async function addBooks(files: readonly BookFile[], origin: 'chosen' | 'dropped' | 'opened') {
    if (files.length === 0) return;
    if (view.kind === 'sections') showSection('library');
    const outcomes = await shelf.add(files);
    const [only] = outcomes;
    if (outcomes.length !== 1 || !only || only.kind === 'problem') return;
    if (only.kind === 'existing' || origin === 'opened') {
      shelf.dismissOutcomes();
      await openBook(only.id);
    }
  }

  async function chooseBooks() {
    await addBooks(await platform.chooseBookFiles(), 'chosen');
  }

  async function addFolder() {
    const folder = await platform.chooseFolder();
    if (folder === undefined) return;
    if (!settings.libraryFolders.includes(folder)) {
      await update('libraryFolders', [...settings.libraryFolders, folder]);
    }
    showSection('library');
    await scanFolders([folder]);
  }

  /** Adds new books from library folders; files that can't be added are reported once, then left alone. */
  async function scanFolders(folders: readonly string[]) {
    const outcomes = await shelf.scanFolders(folders, settings.refusedFiles);
    const refused = outcomes.flatMap((outcome) =>
      outcome.kind === 'problem' && outcome.path !== undefined ? [outcome.path] : [],
    );
    if (refused.length > 0) await update('refusedFiles', [...settings.refusedFiles, ...refused]);
  }

  async function openBook(id: number) {
    const book = await shelf.open(id);
    if (!book) return;
    reading = { kind: 'book', book };
    view = { kind: 'typing', page: 1, attempt: 0 };
  }

  function openSample() {
    reading = { kind: 'sample' };
    view = { kind: 'typing', page: 1, attempt: 0 };
  }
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
    if (page < 1 || page > pages.length) return;
    view = { kind: 'typing', page, attempt: 0 };
  }

  function showSection(next: Section) {
    section = next;
    view = { kind: 'sections' };
  }

  async function update<K extends SettingKey>(key: K, value: Settings[K]) {
    // A new page length keeps the reader on the page that holds where they were.
    if (
      key === 'pageLength' &&
      reading &&
      view.kind === 'typing' &&
      value !== settings.pageLength
    ) {
      const here = pages[view.page - 1];
      settings = { ...settings, [key]: value };
      view = { kind: 'typing', page: samePlace(pages, here), attempt: 0 };
    } else {
      settings = { ...settings, [key]: value };
    }
    const saved = await platform.saveSetting(key, serializeSetting(value));
    if (!saved.ok) notice = 'Pagewright couldn’t save that change. It will last until you quit.';
  }

  function run(command: Command) {
    switch (command) {
      case 'import-books':
        void chooseBooks();
        break;
      case 'add-library-folder':
        void addFolder();
        break;
      case 'find':
        if (view.kind !== 'sections') break;
        showSection('library');
        // The field appears once the library has drawn.
        queueMicrotask(() => {
          searchField?.focus();
          searchField?.select();
        });
        break;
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
  {#if notice ?? shelf.problem}
    <p class="notice" role="status">{notice ?? shelf.problem}</p>
  {/if}
  <main>
    {#if view.kind === 'typing' && reading}
      {@const page = pages[view.page - 1]}
      {#if page}
        {#key `${String(view.page)}-${String(view.attempt)}-${pageLength}`}
          <Typing
            source={page}
            book={readingTitle(reading)}
            chapter={page.chapter}
            page={view.page}
            pages={pages.length}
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
        {shelf}
        bind:query
        bind:searchField
        onimport={() => void chooseBooks()}
        onfolders={() => (dialog = 'folders')}
        onopen={(id: number) => void openBook(id)}
        onsample={openSample}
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

{#if shelf.progress || shelf.outcomes.length > 0}
  <ImportPanel
    progress={shelf.progress}
    outcomes={shelf.outcomes}
    ondismiss={() => {
      shelf.dismissOutcomes();
    }}
  />
{/if}

{#if dropping}
  <div class="drop" aria-hidden="true">
    <p>Drop to add to your library</p>
  </div>
{/if}

<FoldersDialog
  open={dialog === 'folders'}
  folders={settings.libraryFolders}
  canChoose={platform.canChooseFolders}
  onadd={() => void addFolder()}
  onremove={(folder) =>
    void update(
      'libraryFolders',
      settings.libraryFolders.filter((other) => other !== folder),
    )}
  onclose={() => (dialog = 'none')}
/>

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

  .drop {
    position: fixed;
    inset: var(--space-3);
    z-index: 10;
    display: grid;
    place-items: center;
    border: 2px dashed var(--color-accent);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-page) 96%, transparent);
    pointer-events: none;
  }

  .drop p {
    font-size: var(--text-xl);
    font-weight: 600;
    color: var(--color-accent);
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
