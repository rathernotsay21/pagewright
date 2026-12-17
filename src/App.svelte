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
  import Book from './screens/Book.svelte';
  import Classics from './screens/Classics.svelte';
  import Library from './screens/Library.svelte';
  import Recent from './screens/Recent.svelte';
  import Test from './screens/Test.svelte';
  import Typing from './screens/typing/Typing.svelte';
  import { Importer } from './lib/import/importer';
  import FoldersDialog from './lib/library/FoldersDialog.svelte';
  import ImportPanel from './lib/library/ImportPanel.svelte';
  import {
    averageOf,
    bookProgress,
    nextUntyped,
    pagesDone,
    typedSpans,
  } from './lib/library/progress';
  import { readingPages, samePlace } from './lib/library/reading';
  import { Shelf } from './lib/library/shelf.svelte';
  import type { PageTyped, RecentPage, StoredBook } from './lib/library/types';
  import type { Numbers } from './lib/engine/session';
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
  /**
   * What fills the window: the sections, the current book's page, or a page being typed
   * (`attempt` restarts it; `sample` types the built-in sample instead of the book).
   */
  type View =
    | { kind: 'sections' }
    | { kind: 'book' }
    | { kind: 'typing'; page: number; attempt: number; sample: boolean };
  let view = $state<View>({ kind: 'sections' });

  interface Current {
    readonly book: StoredBook;
    /** Pages finished since the last reset. */
    readonly typed: readonly PageTyped[];
    readonly resume: { readonly chapter: number; readonly offset: number };
  }

  /** The book last opened: shown on its page, typed, and offered in the Continue strip. */
  let current: Current | undefined = $state.raw();
  const pageLength = $derived(settings.pageLength);
  // Pages change with the book and the page length, not with every page typed.
  const currentBook = $derived(current?.book);
  const bookPages = $derived(
    currentBook ? readingPages({ kind: 'book', book: currentBook }, pageLength) : [],
  );
  const samplePages = readingPages({ kind: 'sample' }, 'standard');
  const typingSample = $derived(view.kind === 'typing' && view.sample);
  const pages = $derived(typingSample ? samplePages : bookPages);
  const spans = $derived(current ? typedSpans(current.book.chapters, current.typed) : []);
  const fraction = $derived(current ? bookProgress(current.book.chapters, spans).fraction : 0);
  const resumePage = $derived(
    current
      ? samePlace(bookPages, {
          chapterIndex: current.resume.chapter,
          start: current.resume.offset,
        })
      : 1,
  );
  const continuePage = $derived(
    current ? nextUntyped(pagesDone(current.book.chapters, spans, bookPages), resumePage) : 1,
  );
  let recent: RecentPage[] | undefined = $state.raw();
  let fullscreen = $state(false);
  let dialog: 'none' | 'about' | 'shortcuts' | 'folders' = $state('none');
  let dropping = $state(false);
  let query = $state('');
  let searchField: HTMLInputElement | undefined = $state();

  const importer = new Importer();
  // svelte-ignore state_referenced_locally
  const shelf = new Shelf(platform, (name, bytes) => importer.read(name, bytes));

  // List the shelf and pick up the last book, then add new books from library folders.
  $effect(() => {
    void shelf.refresh().then(async () => {
      const last = shelf.books.find((book) => book.openedAt !== null);
      if (last && !current) adopt(await shelf.load(last.id));
      await scanFolders(untrack(() => settings.libraryFolders));
    });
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
   * Adds books and shows the library. A single book opened with Pagewright opens its page,
   * and so does a file that is already on the shelf.
   */
  async function addBooks(files: readonly BookFile[], origin: 'chosen' | 'dropped' | 'opened') {
    if (files.length === 0) return;
    if (view.kind !== 'typing') showSection('library');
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

  function currentOf(loaded: { book: StoredBook; typed: PageTyped[] }): Current {
    return {
      book: loaded.book,
      typed: loaded.typed,
      resume: { chapter: loaded.book.resumeChapter, offset: loaded.book.resumeOffset },
    };
  }

  /** Makes a book loaded at launch the current one, unless another was opened meanwhile. */
  function adopt(loaded: { book: StoredBook; typed: PageTyped[] } | undefined) {
    if (loaded && !current) current = currentOf(loaded);
  }

  /** Opens a book's page, or with `typing`, its next page to type. */
  async function openBook(id: number, typing = false) {
    const loaded = await shelf.open(id);
    if (!loaded) return;
    current = currentOf(loaded);
    if (typing) typePage(continuePage);
    else view = { kind: 'book' };
  }

  function openSample() {
    view = { kind: 'typing', page: 1, attempt: 0, sample: true };
  }

  /** Types a page of the current book and remembers it as the place to pick up from. */
  function typePage(page: number) {
    view = { kind: 'typing', page, attempt: 0, sample: false };
    remember(page);
  }

  function remember(page: number) {
    const at = bookPages[page - 1];
    if (!current || !at) return;
    current = { ...current, resume: { chapter: at.chapterIndex, offset: at.start } };
    void platform.setResume(current.book.id, at.chapterIndex, at.start);
  }

  /** Saves a finished page; the next page becomes the place to pick up from. */
  async function finishPage(numbers: Numbers, characters: number) {
    if (!current || view.kind !== 'typing' || view.sample) return;
    const page = bookPages[view.page - 1];
    if (!page) return;
    const next = bookPages[view.page] ?? page;
    const typed: PageTyped[] = [
      ...current.typed,
      {
        chapter: page.chapterIndex,
        start: page.start,
        end: page.end,
        finishedAt: Date.now(),
        activeMs: numbers.activeMs,
        wpm: numbers.wpm,
        accuracy: numbers.accuracy,
        mistakes: numbers.mistakes,
      },
    ];
    const { chapters } = current.book;
    const progress = bookProgress(chapters, typedSpans(chapters, typed)).fraction;
    current = { ...current, typed, resume: { chapter: next.chapterIndex, offset: next.start } };
    const saved = await platform.finishPage({
      bookId: current.book.id,
      chapter: page.chapterIndex,
      start: page.start,
      end: page.end,
      activeMs: Math.round(numbers.activeMs),
      characters,
      correct: numbers.correctChars,
      keystrokes: numbers.keystrokes,
      mistakes: numbers.mistakes,
      wpm: numbers.wpm,
      rawWpm: numbers.rawWpm,
      accuracy: numbers.accuracy,
      progress,
      resumeChapter: next.chapterIndex,
      resumeOffset: next.start,
    });
    if (!saved.ok) notice = `Pagewright couldn’t save that page: ${saved.error.message}`;
    void shelf.refresh();
  }

  async function skipChapter(chapter: number, skipped: boolean) {
    if (!current) return;
    const chapters = current.book.chapters.map((other, index) =>
      index === chapter ? { ...other, skipped } : other,
    );
    const progress = bookProgress(chapters, typedSpans(chapters, current.typed)).fraction;
    current = { ...current, book: { ...current.book, chapters } };
    const saved = await platform.setChapterSkipped(current.book.id, chapter, skipped, progress);
    if (!saved.ok) notice = `Pagewright couldn’t change that chapter: ${saved.error.message}`;
    void shelf.refresh();
  }

  async function resetProgress() {
    if (!current) return;
    const id = current.book.id;
    current = { ...current, typed: [], resume: { chapter: 0, offset: 0 } };
    const saved = await platform.resetProgress(id);
    if (!saved.ok) notice = `Pagewright couldn’t reset the book: ${saved.error.message}`;
    void shelf.refresh();
  }

  async function loadRecent() {
    const loaded = await platform.recentPages(500);
    recent = loaded.ok ? loaded.value : [];
    if (!loaded.ok) notice = `Pagewright couldn’t list recent pages: ${loaded.error.message}`;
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
    if (view.kind !== 'typing' || page < 1 || page > pages.length) return;
    view = { ...view, page, attempt: 0 };
    if (!view.sample) remember(page);
  }

  function showSection(next: Section) {
    section = next;
    view = { kind: 'sections' };
    if (next === 'recent') void loadRecent();
  }

  function leaveTyping() {
    if (view.kind === 'typing' && !view.sample && current) view = { kind: 'book' };
    else showSection('library');
  }

  async function update<K extends SettingKey>(key: K, value: Settings[K]) {
    // A new page length keeps the reader on the page that holds where they were.
    if (key === 'pageLength' && view.kind === 'typing' && value !== settings.pageLength) {
      const here = pages[view.page - 1];
      settings = { ...settings, [key]: value };
      view = { ...view, page: samePlace(pages, here), attempt: 0 };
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
        if (view.kind === 'typing') break;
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
  {#if view.kind !== 'typing'}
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
    {#if view.kind === 'typing'}
      {@const page = pages[view.page - 1]}
      {#if page}
        {#key `${String(view.page)}-${String(view.attempt)}-${pageLength}-${String(view.sample)}`}
          <Typing
            source={page}
            book={view.sample ? 'Sample' : (current?.book.title ?? '')}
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
            onexit={leaveTyping}
            exitTo={view.sample ? 'library' : 'book'}
            average={view.sample || !current ? undefined : averageOf(current.typed)}
            oncomplete={(numbers: Numbers, characters: number) =>
              void finishPage(numbers, characters)}
          />
        {/key}
      {/if}
    {:else if view.kind === 'book' && current}
      <Book
        book={current.book}
        cover={shelf.covers.get(current.book.id)}
        pages={bookPages}
        typed={current.typed}
        current={resumePage}
        onpage={typePage}
        onskip={(chapter: number, skipped: boolean) => void skipChapter(chapter, skipped)}
        onreset={() => void resetProgress()}
        onback={() => {
          showSection('library');
        }}
      />
    {:else if section === 'library'}
      {@const summary = current && shelf.books.find((book) => book.id === current?.book.id)}
      <Library
        {shelf}
        bind:query
        bind:searchField
        continuing={summary && current && bookPages.length > 0
          ? {
              book: summary,
              chapter: bookPages[continuePage - 1]?.chapter ?? '',
              page: continuePage,
              pages: bookPages.length,
              progress: fraction,
            }
          : undefined}
        oncontinue={() => {
          if (current) typePage(continuePage);
        }}
        onimport={() => void chooseBooks()}
        onfolders={() => (dialog = 'folders')}
        onopen={(id: number) => void openBook(id)}
        onsample={openSample}
      />
    {:else if section === 'recent'}
      <Recent pages={recent} onopen={(id: number) => void openBook(id)} />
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
