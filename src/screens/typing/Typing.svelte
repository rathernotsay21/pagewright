<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { untrack } from 'svelte';
  import { buildPage, wordTexts, type PageSource } from '../../lib/engine/page';
  import {
    TypingSession,
    type InputResult,
    type Numbers,
    type SessionSnapshot,
  } from '../../lib/engine/session';
  import type { SettingKey, Settings } from '../../lib/app/settings';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import { cleanWords } from '../../lib/stats/format';
  import PauseCard from './PauseCard.svelte';
  import ResultsCard from './ResultsCard.svelte';
  import TypingBar from './TypingBar.svelte';
  import TypingPage from './TypingPage.svelte';
  import TypingSettings from './TypingSettings.svelte';

  interface Props {
    source: PageSource;
    book: string;
    chapter: string;
    page: number;
    pages: number;
    settings: Settings;
    fullscreen: boolean;
    onsetting: <K extends SettingKey>(key: K, value: Settings[K]) => void;
    onpage: (page: number) => void;
    onrestart: () => void;
    onexit: () => void;
    /** Where leaving goes, for the back button: "library" or "book". */
    exitTo?: 'library' | 'book';
    /** The reader's average in this book before this page, to compare with. */
    average?: { wpm: number; accuracy: number } | undefined;
    /** Called once when the page is finished. */
    oncomplete?: (numbers: Numbers, characters: number) => void;
    /** The page as left part-way last time, to carry on from. */
    saved?: SessionSnapshot | undefined;
    /** Called after each change to a page not yet finished, so it can be saved. */
    onprogress?: (snapshot: SessionSnapshot, numbers: Numbers) => void;
  }

  let {
    source,
    book,
    chapter,
    page,
    pages,
    settings,
    fullscreen,
    onsetting,
    onpage,
    onrestart,
    onexit,
    exitTo = 'library',
    average,
    oncomplete,
    saved,
    onprogress,
  }: Props = $props();

  // Compared against the average from before this page, not one that already counts it.
  const before = untrack(() => average);

  function create(from?: SessionSnapshot): TypingSession {
    const created = new TypingSession(
      buildPage(source, { skipPunctuation: settings.skipPunctuation }),
      {
        errorMode: settings.errorMode,
        breakKey: settings.breakKey,
        idleMs: settings.idleSeconds * 1000,
        ignoreAccents: settings.ignoreAccents,
        ignoreCase: settings.ignoreCase,
      },
    );
    if (from) created.restore(from);
    return created;
  }

  // A page left part-way opens where it was left, with the clock stopped until the next key.
  let session = $state.raw(create(untrack(() => saved)));
  let phase: 'typing' | 'paused' | 'results' = $state('typing');
  let live: Numbers = $state(untrack(() => session.numbers(0)));
  let idle = $state(false);
  let dim = $state(false);
  let settingsOpen = $state(false);
  let autoNext: ReturnType<typeof setTimeout> | undefined;

  const hasNext = $derived(page < pages);
  const missedWords = $derived.by(() => {
    if (phase !== 'results') return [];
    const words = wordTexts(session.chars);
    return cleanWords([...session.missedWords].sort((a, b) => a - b).map((i) => words[i] ?? ''));
  });

  const ruleKeys: readonly SettingKey[] = [
    'errorMode',
    'breakKey',
    'idleSeconds',
    'ignoreAccents',
    'ignoreCase',
    'skipPunctuation',
  ];

  // New rules take effect at once on an untouched page, otherwise from the next one.
  function change<K extends SettingKey>(key: K, value: Settings[K]) {
    onsetting(key, value);
    if (ruleKeys.includes(key) && !session.started) session = create();
  }

  $effect(() => {
    const timer = setInterval(() => {
      idle = phase === 'typing' && session.paused(performance.now());
    }, 250);
    return () => {
      clearInterval(timer);
      clearTimeout(autoNext);
    };
  });

  function refresh() {
    live = session.numbers(performance.now());
  }

  function onresult(result: InputResult) {
    dim = true;
    settingsOpen = false;
    if (result.kind !== 'typed') return;
    if (!result.finished) {
      const now = performance.now();
      onprogress?.(session.snapshot(now), session.numbers(now));
    }
    if (result.finished) {
      refresh();
      phase = 'results';
      oncomplete?.(live, session.chars.length);
      if (settings.autoNextPage && hasNext) autoNext = setTimeout(next, 1500);
      return;
    }
    const endedWord = result.changed.some((i) => {
      const kind = session.chars[i]?.kind;
      return (kind === 'space' || kind === 'break') && session.states[i] !== 'wrong';
    });
    if (settings.statsRate === 'word' && endedWord) refresh();
  }

  function online() {
    if (settings.statsRate === 'line') refresh();
  }

  function pause() {
    if (phase !== 'typing') return;
    session.hold(performance.now());
    phase = 'paused';
  }

  function resume() {
    phase = 'typing';
  }

  function next() {
    clearTimeout(autoNext);
    if (hasNext) onpage(page + 1);
    else onexit();
  }
</script>

<svelte:window
  onpointermove={() => {
    dim = false;
  }}
/>

<div
  class="typing"
  style:--mistake-color={settings.colorblindMistakes
    ? 'var(--color-error-colorblind)'
    : 'var(--color-error)'}
>
  <div class="chrome" class:dim class:hidden={dim && fullscreen}>
    <TypingBar
      {book}
      {chapter}
      {page}
      {pages}
      stats={settings.statsRate === 'off' || (settings.statsRate === 'page' && phase !== 'results')
        ? undefined
        : live}
      paused={idle}
      {settingsOpen}
      onback={onexit}
      backLabel={exitTo === 'book' ? 'Back to book' : 'Back to library'}
      {onrestart}
      onsettings={() => (settingsOpen = !settingsOpen)}
    >
      {#snippet settingsPanel()}
        <TypingSettings {settings} started={session.started} onchange={change} />
      {/snippet}
    </TypingBar>
  </div>

  <div class="scroller">
    <article>
      <TypingPage
        {session}
        caretStyle={settings.caretStyle}
        smoothCaret={settings.smoothCaret}
        mistakeDisplay={settings.mistakeDisplay}
        accepting={phase === 'typing'}
        {onresult}
        {online}
        onescape={pause}
      />
      {#if phase === 'results'}
        <ResultsCard
          numbers={live}
          {missedWords}
          {hasNext}
          average={before}
          doneLabel={exitTo === 'book' ? 'Back to book' : 'Back to library'}
          oncontinue={next}
        />
      {/if}
      <nav class="pages" class:dim aria-label="Pages">
        <IconButton
          label="Previous page"
          disabled={page <= 1}
          onclick={() => {
            onpage(page - 1);
          }}
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
        </IconButton>
        <IconButton
          label="Next page"
          disabled={!hasNext}
          onclick={() => {
            onpage(page + 1);
          }}
        >
          <ChevronRight size={18} strokeWidth={1.75} />
        </IconButton>
      </nav>
    </article>
    {#if phase === 'paused'}
      <PauseCard onresume={resume} {onrestart} onback={onexit} />
    {/if}
  </div>
</div>

<style>
  .typing {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .chrome {
    transition: opacity var(--duration-panel) var(--ease-out);
  }

  .chrome.dim {
    opacity: 0.3;
  }

  .chrome.hidden {
    opacity: 0;
  }

  .chrome:focus-within {
    opacity: 1;
  }

  .scroller {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: auto;
    scroll-behavior: smooth;
  }

  article {
    padding: var(--space-7) var(--space-6) 40vh;
  }

  .pages {
    display: flex;
    justify-content: center;
    gap: var(--space-4);
    margin-top: var(--space-6);
    transition: opacity var(--duration-panel) var(--ease-out);
  }

  .pages.dim {
    opacity: 0.3;
  }

  @media (prefers-reduced-motion: reduce) {
    .scroller {
      scroll-behavior: auto;
    }
  }
</style>
