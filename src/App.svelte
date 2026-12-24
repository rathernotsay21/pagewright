<script lang="ts">
  import { tick, untrack } from 'svelte';
  import AppDialogs from './lib/app/AppDialogs.svelte';
  import { LibraryData } from './lib/app/data.svelte';
  import { askDue, checkDue, isNewer, putOffToday, Updates } from './lib/app/updates.svelte';
  import Toolbar from './lib/app/Toolbar.svelte';
  import { sectionLabels, type Command, type Section } from './lib/app/commands';
  import {
    readingFonts,
    serializeSetting,
    stepReadingSize,
    type SettingKey,
    type Settings,
    type TestLength,
  } from './lib/app/settings';
  import { matchShortcut } from './lib/app/shortcuts';
  import type { Platform } from './lib/platform/types';
  import Book from './screens/Book.svelte';
  import Classics from './screens/Classics.svelte';
  import { StarterArt } from './lib/classics/starter-art.svelte';
  import { CurrentBook } from './lib/app/current.svelte';
  import { randomPassage, testRun, weakWordsRun, wordRun } from './lib/app/runs';
  import type { DialogName, Run, View } from './lib/app/view';
  import { pause } from './lib/library/decoded';
  import Library from './screens/Library.svelte';
  import Recent from './screens/Recent.svelte';
  import Stats from './screens/Stats.svelte';
  import Test from './screens/Test.svelte';
  import Typing from './screens/typing/Typing.svelte';
  import { Browse } from './lib/classics/browse.svelte';
  import { gutenbergCatalog } from './lib/classics/catalog';
  import { starterFile, welcomeBook } from './lib/classics/starter';
  import { Importer } from './lib/import/importer';
  import ImportPanel from './lib/library/ImportPanel.svelte';
  import PasteDialog from './lib/library/PasteDialog.svelte';
  import { PastedText, pastedText } from './lib/library/pasted.svelte';
  import { averageOf } from './lib/library/progress';
  import { readingPages, samePlace } from './lib/library/reading';
  import { Shelf } from './lib/library/shelf.svelte';
  import type { RecentPage } from './lib/library/types';
  import type { Numbers, SessionSnapshot } from './lib/engine/session';
  import type { BookFile } from './lib/platform/types';
  import type { AchievementId } from './lib/stats/achievements';
  import AchievementToast from './lib/stats/AchievementToast.svelte';
  import { charactersFor } from './lib/stats/passage';
  import { StatsRecord } from './lib/stats/record.svelte';
  import type { Tally } from './lib/stats/types';

  interface Props {
    platform: Platform;
    initialSettings: Settings;
    storageProblem: string | undefined;
  }

  let { platform, initialSettings, storageProblem }: Props = $props();

  // svelte-ignore state_referenced_locally
  let settings = $state(initialSettings);
  let notice: string | undefined = $state();
  /** Longest the library waits at launch for the last book to load, in ms. */
  const launchWait = 800;
  let section: Section = $state('library');
  let view = $state<View>({ kind: 'sections' });

  /** The book last opened: shown on its page, typed, and offered in the Continue strip. */
  // svelte-ignore state_referenced_locally
  const reading = new CurrentBook(
    platform,
    () => settings.pageLength,
    (problem) => (notice = problem),
  );
  const current = $derived(reading.book);
  const bookPages = $derived(reading.pages);
  const samplePages = readingPages({ kind: 'sample' }, 'standard');
  const typingSample = $derived(view.kind === 'typing' && view.sample);
  const pages = $derived(typingSample ? samplePages : bookPages);
  let recent: RecentPage[] | undefined = $state.raw();
  /** Statistics, read when the Stats or Typing test section opens. */
  // svelte-ignore state_referenced_locally
  const record = new StatsRecord(platform, (problem) => (notice = problem));
  /** Achievements to announce, and the screen they were earned on. */
  let toasts: AchievementId[] = $state.raw([]);
  let toastView: View | undefined = $state.raw();
  let fullscreen = $state(false);
  let dialog: DialogName = $state('none');
  let dropping = $state(false);
  let query = $state('');
  let searchField: HTMLInputElement | undefined = $state();

  const importer = new Importer();
  // svelte-ignore state_referenced_locally
  const shelf = new Shelf(platform, (name, bytes) => importer.read(name, bytes));
  const pasted = new PastedText((name, bytes) => importer.read(name, bytes));
  // svelte-ignore state_referenced_locally
  const browse = new Browse(gutenbergCatalog(platform));
  // svelte-ignore state_referenced_locally
  const starterArt = new StarterArt(platform);
  // svelte-ignore state_referenced_locally
  const data = new LibraryData(platform, (problem) => (notice = problem));
  /** Shown across the top of the window. */
  const problem = $derived(notice ?? storageProblem ?? shelf.problem);
  // After a restore the app reloads; this says what it did, with Undo.
  data.announce();
  // svelte-ignore state_referenced_locally
  const updates = new Updates(
    platform,
    (problem) => (notice = problem),
    (at, newer) => {
      void update('lastUpdateCheck', at);
      void update('foundUpdate', newer);
    },
    waitingUpdate(),
  );
  const hourMs = 60 * 60 * 1000;
  /** The time, to the hour: whether the daily check, a reminder or the question is due again. */
  let now = $state(Date.now());
  /**
   * The launch book is picked: until then the library holds back, so its Continue card
   * doesn't arrive late and push the shelf down.
   */
  let launched = $state(false);

  // List the shelf and pick up the last book, then add new books from library folders.
  $effect(() => {
    void shelf.refresh().then(async () => {
      const last = shelf.books.find((book) => book.openedAt !== null);
      // A very long book only holds the library back so long.
      const picked =
        last && !current
          ? shelf.load(last.id).then((loaded) => {
              reading.adopt(loaded);
            })
          : undefined;
      await Promise.race([picked, pause(launchWait)]);
      launched = true;
      await picked;
      // Read the Free classics covers now, while nothing else is going on.
      void starterArt.read();
      await addWelcomeBook();
      await checkAchievements();
      await scanFolders(untrack(() => settings.libraryFolders));
    });
    return () => {
      importer.dispose();
    };
  });

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), hourMs);
    return () => {
      clearInterval(timer);
    };
  });

  // A restored backup can bring the switch along from a copy that updates itself.
  const checksForUpdates = $derived(platform.updatesItself && settings.checkForUpdates);

  // At launch, as the switch is turned on, and every hour, looks whether a day has passed since
  // the last check. The check itself is untracked: following its state would start the next one
  // the moment one failed, over and over without a connection.
  $effect(() => {
    const on = checksForUpdates;
    // Up to an hour old when the switch is turned on.
    const at = Math.max(now, Date.now());
    untrack(() => {
      if (checkDue(on, settings.lastUpdateCheck, at)) void updates.check();
    });
  });

  /** The version found by an earlier check, unless it has been installed since. */
  function waitingUpdate() {
    const { checkForUpdates, foundUpdate } = settings;
    return platform.updatesItself &&
      checkForUpdates &&
      foundUpdate &&
      isNewer(foundUpdate.version, platform.version)
      ? foundUpdate
      : null;
  }

  /** Turns the daily check on or off. Either way the Library doesn't ask about it again. */
  function chooseUpdates(on: boolean) {
    void update('updatesAsked', true);
    void update('checkForUpdates', on);
  }

  /** Not now: the Library asks again in a month. */
  function askUpdatesLater() {
    now = Date.now();
    void update('updatesNotNowAt', now);
  }

  /** Later: the new version is offered again the next day. */
  function offerLater() {
    now = Date.now();
    void update('updateLaterAt', now);
  }

  /** The new version to offer now. With the daily check off, only Settings shows one. */
  const offered = $derived(
    checksForUpdates &&
      updates.state.kind === 'available' &&
      !putOffToday(settings.updateLaterAt, now)
      ? updates.state.update
      : undefined,
  );
  // The Library shows it in a card above the books. Recent, Free classics, Stats and an empty
  // Library have a note at the bottom, though not over another one. Typing isn't interrupted.
  const offeredInNote = $derived(
    view.kind === 'sections' &&
      (section === 'library'
        ? launched && shelf.loaded && shelf.books.length === 0
        : section !== 'test') &&
      !toasts[0] &&
      !shelf.removed
      ? offered
      : undefined,
  );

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
   * and so does a file that is already on the shelf. Returns whether every file was added.
   */
  async function addBooks(
    files: readonly BookFile[],
    origin: 'chosen' | 'dropped' | 'opened' | 'pasted' | 'pasted to type',
  ): Promise<boolean> {
    if (files.length === 0) return true;
    if (view.kind !== 'typing') showSection('library');
    const outcomes = await shelf.add(files);
    const [only] = outcomes;
    if (outcomes.length !== 1 || !only || only.kind === 'problem')
      return outcomes.every((outcome) => outcome.kind !== 'problem');
    const typing = origin === 'pasted to type';
    if (only.kind === 'existing' || origin === 'opened' || typing) {
      shelf.dismissOutcomes();
      await openBook(only.id, typing);
    }
    return true;
  }

  /** Adds the text in the paste window as a book. If that fails, the text stays in the window. */
  async function addPasted(then: 'show' | 'type') {
    dialog = 'none';
    if (await addBooks([pasted.file()], then === 'type' ? 'pasted to type' : 'pasted'))
      pasted.start();
  }

  /** Paste text in the menu: the window opens and takes the clipboard, as Ctrl+V would. */
  async function pasteFromMenu() {
    pasted.start();
    dialog = 'paste';
    await tick();
    await platform.paste();
  }

  /** Pasting on the Library starts a book; in a text field it's an ordinary paste. */
  const pasteStartsBook = (target: EventTarget | null) =>
    view.kind === 'sections' &&
    section === 'library' &&
    dialog === 'none' &&
    !document.querySelector('dialog[open]') &&
    !(target instanceof HTMLInputElement);

  function onpaste(event: ClipboardEvent) {
    if (!pasteStartsBook(event.target)) return;
    const text = pastedText(event.clipboardData);
    if (text === undefined) return;
    event.preventDefault();
    pasted.start(text);
    dialog = 'paste';
  }

  /** A first launch puts Alice on the empty shelf, once, so there's a book to open right away. */
  async function addWelcomeBook() {
    if (settings.welcomeBookAdded || !shelf.loaded) return;
    await update('welcomeBookAdded', true);
    if (shelf.books.length === 0)
      await shelf.add([starterFile(welcomeBook, platform)], { quiet: true });
  }

  async function chooseBooks() {
    await addBooks(await platform.chooseBookFiles(), 'chosen');
  }

  async function addFolder() {
    const folder = await platform.chooseFolder();
    if (folder === undefined) return;
    showSection('library');
    if (!settings.libraryFolders.includes(folder)) {
      await update('libraryFolders', [...settings.libraryFolders, folder]);
    }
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

  /** Focuses a book's card once the shelf has drawn it; a big shelf draws over a few frames. */
  function focusCard(id: number, frames = 60) {
    const card = document.querySelector<HTMLElement>(`[data-book="${String(id)}"]`);
    if (card) card.focus();
    else if (frames > 0)
      requestAnimationFrame(() => {
        focusCard(id, frames - 1);
      });
  }

  /** Opens a book's page, or with `typing`, its next page to type. */
  async function openBook(id: number, typing = false) {
    clearProblems();
    const loaded = await shelf.open(id);
    if (!loaded) return;
    reading.open(loaded);
    if (typing) typePage(reading.continuePage);
    else showBook();
  }

  function openSample() {
    view = { kind: 'typing', page: 1, attempt: 0, sample: true };
  }

  /** Types a page of the current book and remembers it as the place to pick up from. */
  function typePage(page: number) {
    view = { kind: 'typing', page, attempt: 0, sample: false };
    reading.remember(page);
  }

  /** Saves a finished page; the next page becomes the place to pick up from. */
  async function finishPage(numbers: Numbers, characters: number, tally: Tally) {
    if (view.kind !== 'typing' || view.sample) return;
    const finished = await reading.finish(view.page, numbers, characters, tally);
    if (!finished) return;
    await shelf.refresh();
    await checkAchievements(finished.chapterFinished);
  }

  /** Saves a finished test or drill. */
  async function finishRun(run: Run, numbers: Numbers, characters: number, tally: Tally) {
    const saved = await platform.addRun({
      kind: run.kind,
      seconds: run.seconds,
      bookId: run.bookId,
      activeMs: Math.round(numbers.activeMs),
      characters,
      correct: numbers.correctChars,
      keystrokes: numbers.keystrokes,
      mistakes: numbers.mistakes,
      wpm: numbers.wpm,
      rawWpm: numbers.rawWpm,
      accuracy: numbers.accuracy,
    });
    if (!saved.ok) notice = `Pagewright couldn’t save that result: ${saved.error.message}`;
    await platform.addTally(tally);
    await checkAchievements();
  }

  /** Records achievements newly earned and announces each one once. */
  async function checkAchievements(chapterFinished = false) {
    const announced = await record.newlyEarned({
      booksFinished: shelf.books.filter((book) => book.progress >= 1).length,
      goal: settings.dailyGoal,
      chapterFinished,
    });
    if (announced.length === 0) return;
    toasts = [...toasts, ...announced];
    toastView = view;
    if (view.kind === 'sections') void record.read();
  }

  async function startTest() {
    const seconds = settings.testLength;
    const passage = await randomPassage(platform, shelf.books, charactersFor(seconds));
    view = { kind: 'run', run: testRun(seconds, passage), attempt: 0 };
  }

  /** A minute of the words missed most, mixed with book words holding the slowest pairs. */
  async function startDrill() {
    const weak = await record.weakSpots();
    if (!weak) return;
    const run = weakWordsRun(weak, await randomPassage(platform, shelf.books, 4000), Math.random);
    if (!run) {
      notice = 'Type a few pages first: the drill is built from the words you miss.';
      return;
    }
    view = { kind: 'run', run, attempt: 0 };
  }

  /** A short drill of one missed word; afterwards, on to where the reader was going. */
  function practiceWord(word: string) {
    view = { kind: 'run', run: wordRun(word, view, pages.length, !!current), attempt: 0 };
  }

  function leaveRun() {
    if (view.kind !== 'run') return;
    const { back } = view.run;
    if (back.kind === 'typing') typePage(back.page);
    else if (back.kind === 'book') showBook();
    else showSection(section);
  }

  function restartRun() {
    if (view.kind !== 'run') return;
    // A test starts over on a new passage; a drill on the same words.
    if (view.run.kind === 'test') void startTest();
    else view = { ...view, attempt: view.attempt + 1 };
  }

  /** Keeps a page part-way typed, so it reopens at the same letter. */
  function saveDraft(snapshot: SessionSnapshot, numbers: Numbers) {
    if (view.kind !== 'typing' || view.sample) return;
    reading.saveDraft(view.page, snapshot, numbers);
  }

  /** Restarting a page forgets what was typed on it. */
  function restartPage() {
    if (view.kind === 'run') {
      restartRun();
      return;
    }
    if (view.kind !== 'typing') return;
    const page = pages[view.page - 1];
    if (!view.sample && page) reading.forgetDraft(page);
    view = { ...view, attempt: view.attempt + 1 };
  }

  async function skipChapter(chapter: number, skipped: boolean) {
    await reading.skipChapter(chapter, skipped);
    void shelf.refresh();
  }

  async function resetProgress(id = current?.id) {
    if (id === undefined) return;
    await reading.reset(id);
    void shelf.refresh();
  }

  async function loadRecent() {
    const loaded = await platform.recentPages(500);
    recent = loaded.ok ? loaded.value : [];
    if (!loaded.ok) notice = `Pagewright couldn’t list recent pages: ${loaded.error.message}`;
  }
  // A book being typed can have its own theme and font; the sample page, tests and drills use the
  // main ones.
  const bookLook = $derived(
    view.kind === 'typing' && !view.sample && current
      ? settings.bookLooks[String(current.id)]
      : undefined,
  );
  const typingSettings = $derived(bookLook ? { ...settings, ...bookLook } : settings);

  /** While a book is typed, a theme or font change is saved for that book alone. */
  function updateTyping<K extends SettingKey>(key: K, value: Settings[K]) {
    if (
      (key === 'theme' || key === 'readingFont') &&
      view.kind === 'typing' &&
      !view.sample &&
      current
    ) {
      const id = String(current.id);
      const look = { theme: typingSettings.theme, readingFont: typingSettings.readingFont };
      void update('bookLooks', { ...settings.bookLooks, [id]: { ...look, [key]: value } });
      return;
    }
    void update(key, value);
  }

  // The chosen theme colors only the typing screens (pages, tests and drills).
  // The library, book pages, classics, tests and stats wear Terracotta: on paper ('clay'), or
  // dark ('clay-dark') with Dark mode on.
  const theme = $derived(
    view.kind === 'typing' || view.kind === 'run'
      ? typingSettings.theme
      : settings.darkMode
        ? 'clay-dark'
        : 'clay',
  );

  /** Dark mode turns the app Terracotta dark and the typing theme Ink; turning it off goes back to Paper. */
  function toggleDarkMode() {
    const dark = !settings.darkMode;
    void update('darkMode', dark);
    void update('theme', dark ? 'ink' : 'paper');
  }

  $effect(() => {
    const root = document.documentElement;
    root.dataset['theme'] = theme;
    root.dataset['os'] = platform.os;
    root.style.setProperty('--reading-size', `${settings.readingSize}px`);
    root.style.setProperty('--font-reading', readingFonts[typingSettings.readingFont].family);
    // The native window behind the page takes the theme's page color too (see setBackground).
    const page = getComputedStyle(root).getPropertyValue('--color-page').trim();
    if (page !== '') void platform.setBackground(page);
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
    if (!view.sample) reading.remember(page);
  }

  /**
   * A problem stays up until the reader goes somewhere else. One that lasts all session stays:
   * a data file that can't be opened, or books that can't be listed.
   */
  function clearProblems() {
    notice = undefined;
    if (shelf.loaded) shelf.problem = undefined;
  }

  function showSection(next: Section) {
    clearProblems();
    section = next;
    view = { kind: 'sections' };
    if (next === 'recent') void loadRecent();
    if (next === 'stats' || next === 'test') void record.read();
  }

  function leaveTyping() {
    if (view.kind === 'typing' && !view.sample && current) showBook();
    else showSection('library');
  }

  function showBook() {
    reading.showDrafts();
    view = { kind: 'book' };
  }

  async function openLink(url: string) {
    const opened = await platform.openLink(url);
    if (!opened.ok) notice = `Pagewright couldn’t open ${url}: ${opened.error.message}`;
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
      case 'paste-text':
        void pasteFromMenu();
        break;
      case 'add-library-folder':
        void addFolder();
        break;
      case 'find':
        if (view.kind === 'typing' || view.kind === 'run') break;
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
      case 'show-stats':
        showSection('stats');
        break;
      case 'text-bigger':
      case 'text-smaller':
      case 'text-reset':
        void update('readingSize', stepReadingSize(settings.readingSize, readingStep[command]));
        break;
      case 'toggle-dark-mode':
        toggleDarkMode();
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
        restartPage();
        break;
      case 'show-settings':
        void data.refresh();
        dialog = 'settings';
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

<svelte:window {onkeydown} {onpaste} />

<div class="app">
  {#if view.kind !== 'typing' && view.kind !== 'run'}
    <Toolbar
      os={platform.os}
      menuBar={platform.menuBar}
      {section}
      darkMode={settings.darkMode}
      onsection={showSection}
      oncommand={run}
    />
  {/if}
  {#if problem}
    <p class="notice" role="status">{problem}</p>
  {/if}
  <main>
    {#if view.kind === 'sections'}
      <!-- The tabs show which screen this is; the heading names it for screen readers. -->
      <h1 class="visually-hidden">{sectionLabels[section]}</h1>
    {/if}
    {#if view.kind === 'typing'}
      {const page = $derived(pages[view.page - 1])}
      {#if page}
        {#key `${String(view.page)}-${String(view.attempt)}-${settings.pageLength}-${String(view.sample)}`}
          <Typing
            source={page}
            book={view.sample ? 'Sample' : (current?.title ?? '')}
            chapter={page.chapter}
            page={view.page}
            pages={pages.length}
            settings={typingSettings}
            {fullscreen}
            onsetting={updateTyping}
            onpage={showPage}
            onrestart={() => {
              run('restart-page');
            }}
            onexit={leaveTyping}
            exitTo={view.sample ? 'library' : 'book'}
            average={view.sample || !current ? undefined : averageOf(reading.typed)}
            oncomplete={(numbers: Numbers, characters: number, tally: Tally) =>
              void finishPage(numbers, characters, tally)}
            saved={view.sample ? undefined : reading.draftOf(page)}
            onprogress={saveDraft}
            onpractice={practiceWord}
          />
        {/key}
      {/if}
    {:else if view.kind === 'run'}
      {const run = $derived(view.run)}
      {#key `${run.title}-${String(view.attempt)}-${String(run.paragraphs.length)}-${run.paragraphs[0] ?? ''}`}
        <Typing
          source={{ paragraphs: run.paragraphs }}
          book={run.title}
          chapter={run.chapter}
          page={1}
          pages={1}
          {settings}
          {fullscreen}
          onsetting={update}
          onpage={() => undefined}
          onrestart={restartRun}
          onexit={leaveRun}
          backLabel={run.backLabel}
          limitMs={run.seconds > 0 ? run.seconds * 1000 : undefined}
          resultsLabel={run.kind === 'test' ? 'Test results' : 'Drill results'}
          oncomplete={(numbers: Numbers, characters: number, tally: Tally) =>
            void finishRun(run, numbers, characters, tally)}
          onpractice={practiceWord}
        />
      {/key}
    {:else if view.kind === 'book' && current}
      <Book
        book={current}
        cover={shelf.covers.get(current.id)}
        pages={bookPages}
        typed={reading.typed}
        drafts={reading.drafts}
        current={reading.resumePage}
        onpage={typePage}
        onskip={(chapter: number, skipped: boolean) => void skipChapter(chapter, skipped)}
        onreset={() => void resetProgress()}
        onback={() => {
          const { id } = current;
          showSection('library');
          // Back on the shelf, focus returns to the book's cover, where it was before.
          void tick().then(() => {
            focusCard(id);
          });
        }}
        onlink={(url: string) => void openLink(url)}
      />
    {:else if section === 'library' && !launched}
      <!-- A moment at launch while the last book is picked; the page stays plain. -->
    {:else if section === 'library'}
      {const summary = $derived(current && shelf.books.find((book) => book.id === current.id))}
      <Library
        {shelf}
        bind:query
        bind:searchField
        continuing={summary && current && bookPages.length > 0
          ? {
              book: summary,
              chapter: bookPages[reading.continuePage - 1]?.chapter ?? '',
              page: reading.continuePage,
              pages: bookPages.length,
              progress: reading.fraction,
            }
          : undefined}
        oncontinue={() => {
          if (current) typePage(reading.continuePage);
        }}
        onimport={() => void chooseBooks()}
        onpaste={() => (dialog = 'paste')}
        onfolders={() => (dialog = 'folders')}
        onopen={(id: number) => void openBook(id)}
        ontype={(id: number) => void openBook(id, true)}
        onreset={(id: number) => void resetProgress(id)}
        onsample={openSample}
        askUpdates={platform.updatesItself &&
          !settings.updatesAsked &&
          askDue(settings.updatesNotNowAt, now)}
        onupdates={() => {
          chooseUpdates(true);
        }}
        onnotnow={askUpdatesLater}
        offered={offered?.version}
        version={platform.version}
        oninstall={() => (updates.asking = true)}
        onlater={offerLater}
      />
    {:else if section === 'recent'}
      <Recent pages={recent} books={shelf.books} onopen={(id: number) => void openBook(id)} />
    {:else if section === 'classics'}
      <Classics
        {browse}
        {shelf}
        {platform}
        art={starterArt}
        showStarter={settings.showStarterShelf}
        onstarter={(show: boolean) => void update('showStarterShelf', show)}
        onopen={(id: number) => void openBook(id)}
      />
    {:else if section === 'test'}
      <Test
        tests={record.history?.filter((typed) => typed.kind === 'test')}
        length={settings.testLength}
        source={shelf.books.some((book) => book.characters > 0) ? 'books' : 'sample'}
        onlength={(length: TestLength) => void update('testLength', length)}
        onstart={() => void startTest()}
      />
    {:else}
      <Stats
        history={record.history}
        weak={record.weak}
        earned={record.earned}
        books={shelf.books}
        goal={settings.dailyGoal}
        ongoal={(goal: number) => void update('dailyGoal', goal)}
        ondrill={() => void startDrill()}
        onpractice={practiceWord}
      />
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

{#if toasts[0] && (toastView === view || (view.kind !== 'typing' && view.kind !== 'run'))}
  {#key toasts[0]}
    <AchievementToast
      id={toasts[0]}
      ondismiss={() => {
        toasts = toasts.slice(1);
      }}
    />
  {/key}
{/if}

{#if dropping}
  <div class="drop" aria-hidden="true">
    <p>Drop to add to your library</p>
  </div>
{/if}

<PasteDialog
  open={dialog === 'paste'}
  {pasted}
  pageLength={settings.pageLength}
  onadd={(then: 'show' | 'type') => void addPasted(then)}
  onclose={() => (dialog = 'none')}
/>

<AppDialogs
  bind:dialog
  {platform}
  {settings}
  {data}
  {updates}
  books={shelf.loaded ? shelf.books.length : undefined}
  offered={offeredInNote}
  onlater={offerLater}
  onsetting={(key, value) => void update(key, value)}
  ondarkmode={toggleDarkMode}
  onaddfolder={() => void addFolder()}
  onchooseupdates={chooseUpdates}
  onstatsreset={() => void record.read()}
/>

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
