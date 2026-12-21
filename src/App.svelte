<script lang="ts">
  import { tick, untrack } from 'svelte';
  import AboutDialog from './lib/app/AboutDialog.svelte';
  import { LibraryData } from './lib/app/data.svelte';
  import ResetStatsDialog from './lib/app/ResetStatsDialog.svelte';
  import RestoreDialog from './lib/app/RestoreDialog.svelte';
  import SettingsDialog from './lib/app/SettingsDialog.svelte';
  import ShortcutsDialog from './lib/app/ShortcutsDialog.svelte';
  import UpdateDialog from './lib/app/UpdateDialog.svelte';
  import { checkDue, Updates } from './lib/app/updates.svelte';
  import Toast from './lib/ui/Toast.svelte';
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
  import { Shelf, type Loaded } from './lib/library/shelf.svelte';
  import type { Draft, DraftSaved, PageTyped, RecentPage, StoredBook } from './lib/library/types';
  import type { Numbers, SessionSnapshot } from './lib/engine/session';
  import type { BookFile, ChosenBackup } from './lib/platform/types';
  import { samplePages as sampleText } from './lib/sample';
  import { earnedBy, type AchievementId } from './lib/stats/achievements';
  import AchievementToast from './lib/stats/AchievementToast.svelte';
  import { byDay, streaksOf } from './lib/stats/history';
  import { charactersFor, passageFrom } from './lib/stats/passage';
  import type { Earned, Tally, Typed, WeakSpots } from './lib/stats/types';
  import { oneWordDrill, slowestPairs, weakWordsDrill, wordsIn } from './lib/stats/weak';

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
  /** Longest the library waits at launch for the last book to load, in ms. */
  const launchWait = 800;
  let section: Section = $state('library');
  /**
   * What fills the window: the sections, the current book's page, or a page being typed
   * (`attempt` restarts it; `sample` types the built-in sample instead of the book).
   */
  type View =
    | { kind: 'sections' }
    | { kind: 'book' }
    | { kind: 'typing'; page: number; attempt: number; sample: boolean }
    | { kind: 'run'; run: Run; attempt: number };

  /** A timed test, or a drill: typed like a page, but saved with statistics only. */
  interface Run {
    readonly kind: 'test' | 'drill';
    /** Its length; 0 for a drill that ends with its text. */
    readonly seconds: number;
    readonly bookId: number | null;
    readonly title: string;
    readonly chapter: string;
    readonly paragraphs: readonly string[];
    /** Where its back button goes. */
    readonly back: View;
    readonly backLabel: string;
  }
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
  /**
   * Pages of the current book typed part-way, by range. Plain, not reactive: it changes with
   * every keystroke, and only a page's first showing and the book page read it.
   */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- deliberately not reactive, see above.
  let drafts = new Map<string, Draft>();
  /** The drafts as the book page last saw them. */
  let draftList: readonly Draft[] = $state.raw([]);
  const rangeKey = (range: { chapter: number; start: number; end: number }) =>
    `${String(range.chapter)}:${String(range.start)}:${String(range.end)}`;
  /** Saves go one at a time, in order; a save waiting its turn is replaced by a newer one. */
  let writes: Promise<unknown> = Promise.resolve();
  let waitingDraft: DraftSaved | undefined;
  /** Statistics, loaded when the Stats or Typing test section opens. */
  let history: Typed[] | undefined = $state.raw();
  let weak: WeakSpots | undefined = $state.raw();
  let earned: Earned[] = $state.raw([]);
  /** Achievements to announce, and the screen they were earned on. */
  let toasts: AchievementId[] = $state.raw([]);
  let toastView: View | undefined = $state.raw();
  let fullscreen = $state(false);
  let dialog: 'none' | 'about' | 'shortcuts' | 'folders' | 'settings' | 'reset-stats' =
    $state('none');
  /** Library folders opened from Settings go back to Settings when closed. */
  let foldersFromSettings = false;
  let dropping = $state(false);
  let query = $state('');
  let searchField: HTMLInputElement | undefined = $state();

  const importer = new Importer();
  // svelte-ignore state_referenced_locally
  const shelf = new Shelf(platform, (name, bytes) => importer.read(name, bytes));
  // svelte-ignore state_referenced_locally
  const browse = new Browse(gutenbergCatalog(platform));
  // svelte-ignore state_referenced_locally
  const starterArt = new StarterArt(platform);
  // svelte-ignore state_referenced_locally
  const data = new LibraryData(platform, (problem) => (notice = problem));
  // After a restore the app reloads; this says what it did, with Undo.
  data.announce();
  // svelte-ignore state_referenced_locally
  const updates = new Updates(
    platform,
    (problem) => (notice = problem),
    (at) => void update('lastUpdateCheck', at),
  );
  /** With the daily check on, the app looks every hour whether a day has passed since the last. */
  const hourMs = 60 * 60 * 1000;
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
      const picked = last && !current ? shelf.load(last.id).then(adopt) : undefined;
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
    if (!settings.checkForUpdates) return;
    const look = () => {
      if (
        checkDue(
          true,
          untrack(() => settings.lastUpdateCheck),
          Date.now(),
        )
      )
        void updates.check();
    };
    look();
    const timer = setInterval(look, hourMs);
    return () => {
      clearInterval(timer);
    };
  });

  /** Answers the Library's question, or the Settings switch. Either way it isn't asked again. */
  function chooseUpdates(on: boolean) {
    void update('updatesAsked', true);
    void update('checkForUpdates', on);
  }

  const updateState = $derived(updates.state);
  // A new version is offered on the Library, Recent, Free classics and Stats, never while typing,
  // and not over another note.
  const offeredOn: readonly Section[] = ['library', 'recent', 'classics', 'stats'];
  const offered = $derived(
    updateState.kind === 'available' &&
      updateState.update.version !== settings.dismissedUpdate &&
      view.kind === 'sections' &&
      offeredOn.includes(section) &&
      !toasts[0] &&
      !shelf.removed
      ? updateState.update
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

  function currentOf(loaded: Loaded): Current {
    drafts = new Map(loaded.drafts.map((draft) => [rangeKey(draft), draft]));
    draftList = loaded.drafts;
    return {
      book: loaded.book,
      typed: loaded.typed,
      resume: { chapter: loaded.book.resumeChapter, offset: loaded.book.resumeOffset },
    };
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

  /** Makes a book loaded at launch the current one, unless another was opened meanwhile. */
  function adopt(loaded: Loaded | undefined) {
    if (loaded && !current) current = currentOf(loaded);
  }

  /** Opens a book's page, or with `typing`, its next page to type. */
  async function openBook(id: number, typing = false) {
    const loaded = await shelf.open(id);
    if (!loaded) return;
    current = currentOf(loaded);
    if (typing) typePage(continuePage);
    else showBook();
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
  async function finishPage(numbers: Numbers, characters: number, tally: Tally) {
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
    const spansAfter = typedSpans(chapters, typed);
    const progress = bookProgress(chapters, spansAfter).fraction;
    const chapterFinished = pagesDone(
      chapters,
      spansAfter,
      bookPages.filter((other) => other.chapterIndex === page.chapterIndex),
    ).every(Boolean);
    current = { ...current, typed, resume: { chapter: next.chapterIndex, offset: next.start } };
    drafts.delete(rangeKey({ chapter: page.chapterIndex, start: page.start, end: page.end }));
    const finished = {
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
    };
    // After any save of this page still waiting, so the finished page clears its draft.
    const saving = writes.then(() => platform.finishPage(finished));
    writes = saving;
    const saved = await saving;
    if (!saved.ok) notice = `Pagewright couldn’t save that page: ${saved.error.message}`;
    await platform.addTally(tally);
    await shelf.refresh();
    await checkAchievements(chapterFinished);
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
    const [typed, had] = await Promise.all([platform.history(), platform.achievements()]);
    if (!typed.ok || !had.ok) return;
    const known = new Set(had.value.map((entry) => entry.id));
    const streaks = streaksOf(byDay(typed.value), settings.dailyGoal, Date.now());
    const fresh = earnedBy({
      history: typed.value,
      booksFinished: shelf.books.filter((book) => book.progress >= 1).length,
      bestStreak: streaks.best,
      chapterFinished,
    }).filter((id) => !known.has(id));
    const announced: AchievementId[] = [];
    for (const id of fresh) {
      const added = await platform.earn(id);
      if (added.ok && added.value) announced.push(id);
    }
    if (announced.length === 0) return;
    toasts = [...toasts, ...announced];
    toastView = view;
    if (view.kind === 'sections') void loadStats();
  }

  async function loadStats() {
    const [typed, spots, had] = await Promise.all([
      platform.history(),
      platform.weakSpots(),
      platform.achievements(),
    ]);
    history = typed.ok ? typed.value : [];
    weak = spots.ok ? spots.value : undefined;
    earned = had.ok ? had.value : [];
    if (!typed.ok) notice = `Pagewright couldn’t read your statistics: ${typed.error.message}`;
  }

  /** A passage from a random book on the shelf, or the sample when there are none. */
  async function randomPassage(characters: number) {
    const candidates = shelf.books.filter((book) => book.characters > 0);
    for (let tries = 0; tries < 3 && candidates.length > 0; tries++) {
      const book = candidates[Math.floor(Math.random() * candidates.length)];
      if (!book) break;
      const loaded = await platform.loadBook(book.id);
      if (!loaded.ok || !loaded.value) continue;
      const passage = passageFrom(loaded.value.chapters, characters, Math.random);
      if (passage) {
        return {
          bookId: book.id,
          title: book.title,
          chapter: loaded.value.chapters[passage.chapter]?.title ?? '',
          paragraphs: passage.paragraphs,
        };
      }
    }
    const sample = sampleText.flatMap((page) => page.paragraphs).slice(1);
    const paragraphs: string[] = [];
    while (paragraphs.join(' ').length < characters) paragraphs.push(...sample);
    return {
      bookId: null,
      title: sampleText[0]?.book ?? 'Sample',
      chapter: '',
      paragraphs,
    };
  }

  async function startTest() {
    const seconds = settings.testLength;
    const passage = await randomPassage(charactersFor(seconds));
    view = {
      kind: 'run',
      run: {
        kind: 'test',
        seconds,
        ...passage,
        back: { kind: 'sections' },
        backLabel: 'Back to typing test',
      },
      attempt: 0,
    };
  }

  /** A minute of the words missed most, mixed with book words holding the slowest pairs. */
  async function startDrill() {
    const spots = weak ?? (await platform.weakSpots());
    const found = 'ok' in spots ? (spots.ok ? spots.value : undefined) : spots;
    if (!found) return;
    const passage = await randomPassage(4000);
    const lines = weakWordsDrill(
      found.words,
      slowestPairs(found),
      wordsIn(passage.paragraphs.join(' ')),
      Math.random,
    );
    if (lines.length === 0) {
      notice = 'Type a few pages first: the drill is built from the words you miss.';
      return;
    }
    view = {
      kind: 'run',
      run: {
        kind: 'drill',
        seconds: 60,
        bookId: null,
        title: 'Weak words',
        chapter: '',
        paragraphs: lines,
        back: { kind: 'sections' },
        backLabel: 'Back to stats',
      },
      attempt: 0,
    };
  }

  /** A short drill of one missed word; afterwards, on to where the reader was going. */
  function practiceWord(word: string) {
    const from = view;
    let back: View = from;
    let backLabel = 'Back to stats';
    if (from.kind === 'typing') {
      const nextPage = from.page < pages.length ? from.page + 1 : undefined;
      back =
        from.sample || !current
          ? { kind: 'sections' }
          : nextPage !== undefined
            ? { kind: 'typing', page: nextPage, attempt: 0, sample: false }
            : { kind: 'book' };
      backLabel =
        back.kind === 'typing'
          ? 'On to the next page'
          : back.kind === 'book'
            ? 'Back to book'
            : 'Back to library';
    } else if (from.kind === 'run') {
      back = from.run.back;
      backLabel = from.run.backLabel;
    }
    view = {
      kind: 'run',
      run: {
        kind: 'drill',
        seconds: 0,
        bookId: null,
        title: `Practice “${word}”`,
        chapter: '',
        paragraphs: oneWordDrill(word),
        back,
        backLabel,
      },
      attempt: 0,
    };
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
    if (!current || view.kind !== 'typing' || view.sample) return;
    const page = bookPages[view.page - 1];
    if (!page) return;
    const range = { chapter: page.chapterIndex, start: page.start, end: page.end };
    const state = JSON.stringify(snapshot);
    const typed = snapshot.cursor;
    drafts.set(rangeKey(range), { ...range, updatedAt: Date.now(), typed, state });
    const waiting = waitingDraft !== undefined;
    waitingDraft = {
      bookId: current.book.id,
      ...range,
      typed,
      activeMs: Math.round(numbers.activeMs),
      wpm: numbers.wpm,
      accuracy: numbers.accuracy,
      state,
    };
    if (waiting) return;
    writes = writes.then(async () => {
      const next = waitingDraft;
      waitingDraft = undefined;
      if (!next) return;
      const saved = await platform.saveDraft(next);
      if (!saved.ok) notice = `Pagewright couldn’t save your typing: ${saved.error.message}`;
    });
  }

  /** The saved state of a page typed part-way, if there is one and it still reads. */
  function draftOf(page: { chapterIndex: number; start: number; end: number }) {
    const draft = drafts.get(
      rangeKey({ chapter: page.chapterIndex, start: page.start, end: page.end }),
    );
    if (!draft) return undefined;
    try {
      return JSON.parse(draft.state) as SessionSnapshot;
    } catch {
      return undefined;
    }
  }

  /** Restarting a page forgets what was typed on it. */
  function restartPage() {
    if (view.kind === 'run') {
      restartRun();
      return;
    }
    if (view.kind !== 'typing') return;
    const page = pages[view.page - 1];
    if (!view.sample && current && page) {
      const range = { chapter: page.chapterIndex, start: page.start, end: page.end };
      if (drafts.delete(rangeKey(range))) {
        const id = current.book.id;
        writes = writes.then(() => platform.clearDraft(id, range.chapter, range.start, range.end));
      }
    }
    view = { ...view, attempt: view.attempt + 1 };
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

  async function resetProgress(id = current?.book.id) {
    if (id === undefined) return;
    if (current?.book.id === id) {
      current = { ...current, typed: [], resume: { chapter: 0, offset: 0 } };
      drafts = new Map();
      draftList = [];
    }
    const resetting = writes.then(() => platform.resetProgress(id));
    writes = resetting;
    const saved = await resetting;
    if (!saved.ok) notice = `Pagewright couldn’t reset the book: ${saved.error.message}`;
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
      ? settings.bookLooks[String(current.book.id)]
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
      const id = String(current.book.id);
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
  async function backUp() {
    const at = await data.backUp();
    if (at !== undefined) await update('lastBackupAt', at);
  }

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
    if (!view.sample) remember(page);
  }

  function showSection(next: Section) {
    section = next;
    view = { kind: 'sections' };
    if (next === 'recent') void loadRecent();
    if (next === 'stats' || next === 'test') void loadStats();
  }

  function leaveTyping() {
    if (view.kind === 'typing' && !view.sample && current) showBook();
    else showSection('library');
  }

  function showBook() {
    draftList = [...drafts.values()];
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

<svelte:window {onkeydown} />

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
  {#if notice ?? shelf.problem}
    <p class="notice" role="status">{notice ?? shelf.problem}</p>
  {/if}
  <main>
    {#if view.kind === 'sections'}
      <!-- The tabs show which screen this is; the heading names it for screen readers. -->
      <h1 class="visually-hidden">{sectionLabels[section]}</h1>
    {/if}
    {#if view.kind === 'typing'}
      {const page = $derived(pages[view.page - 1])}
      {#if page}
        {#key `${String(view.page)}-${String(view.attempt)}-${pageLength}-${String(view.sample)}`}
          <Typing
            source={page}
            book={view.sample ? 'Sample' : (current?.book.title ?? '')}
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
            average={view.sample || !current ? undefined : averageOf(current.typed)}
            oncomplete={(numbers: Numbers, characters: number, tally: Tally) =>
              void finishPage(numbers, characters, tally)}
            saved={view.sample ? undefined : draftOf(page)}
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
        book={current.book}
        cover={shelf.covers.get(current.book.id)}
        pages={bookPages}
        typed={current.typed}
        drafts={draftList}
        current={resumePage}
        onpage={typePage}
        onskip={(chapter: number, skipped: boolean) => void skipChapter(chapter, skipped)}
        onreset={() => void resetProgress()}
        onback={() => {
          const id = current?.book.id;
          showSection('library');
          // Back on the shelf, focus returns to the book's cover, where it was before.
          if (id !== undefined)
            void tick().then(() => {
              focusCard(id);
            });
        }}
        onlink={(url: string) => void openLink(url)}
      />
    {:else if section === 'library' && !launched}
      <!-- A moment at launch while the last book is picked; the page stays plain. -->
    {:else if section === 'library'}
      {const summary = $derived(
        current && shelf.books.find((book) => book.id === current?.book.id),
      )}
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
        ontype={(id: number) => void openBook(id, true)}
        onreset={(id: number) => void resetProgress(id)}
        onsample={openSample}
        askUpdates={!settings.updatesAsked}
        onupdates={chooseUpdates}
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
        tests={history?.filter((typed) => typed.kind === 'test')}
        length={settings.testLength}
        source={shelf.books.some((book) => book.characters > 0) ? 'books' : 'sample'}
        onlength={(length: TestLength) => void update('testLength', length)}
        onstart={() => void startTest()}
      />
    {:else}
      <Stats
        {history}
        {weak}
        {earned}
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
  onstarter={(show: boolean) => void update('showStarterShelf', show)}
  ondarkmode={toggleDarkMode}
  onbackup={() => void backUp()}
  onrestore={() => {
    void data.choose().then(() => {
      if (data.chosen) dialog = 'none';
    });
  }}
  onreveal={() => void data.revealDataFolder()}
  onswitchback={() => void data.switchBack()}
  onresetstats={() => (dialog = 'reset-stats')}
  checkForUpdates={settings.checkForUpdates}
  update={updateState}
  oncheckforupdates={chooseUpdates}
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
  books={shelf.books.length}
  onrestore={(backup: ChosenBackup) => void data.restore(backup)}
  onclose={() => (data.chosen = undefined)}
/>

<ResetStatsDialog
  open={dialog === 'reset-stats'}
  onreset={() => {
    void data.resetStats().then((reset) => {
      if (reset) void loadStats();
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
    onclose={() => void update('dismissedUpdate', version)}
  />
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
