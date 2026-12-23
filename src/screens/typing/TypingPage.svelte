<script lang="ts">
  import { untrack } from 'svelte';
  import { breakChar } from '../../lib/engine/page';
  import type { InputResult, TypingSession } from '../../lib/engine/session';
  import type { CaretStyle, MistakeDisplay } from '../../lib/app/settings';
  import { interpretInput, interpretKey, type InputAction } from './input';
  import { layOut } from './layout';

  interface Props {
    session: TypingSession;
    caretStyle: CaretStyle;
    smoothCaret: boolean;
    mistakeDisplay: MistakeDisplay;
    /** False while the pause card or results show: keys don't reach the page. */
    accepting: boolean;
    onresult: (result: InputResult) => void;
    online: () => void;
    onescape: () => void;
  }

  let {
    session,
    caretStyle,
    smoothCaret,
    mistakeDisplay,
    accepting,
    onresult,
    online,
    onescape,
  }: Props = $props();

  const blocks = $derived(layOut(session.chars));
  let page: HTMLElement | undefined = $state();
  let field: HTMLTextAreaElement | undefined = $state();
  let caret = $state({ x: 0, y: 0, width: 0, height: 0 });
  let idle = $state(false);
  let refused: number | undefined = $state();
  let spans: HTMLElement[] = [];
  /** What an input method is composing that can't be laid on the page yet (pinyin, kana). */
  let composingRest = $state('');
  let composing = false;
  /** Page characters showing composed-but-uncommitted text. */
  let previewed: number[] = [];
  /** When each composed character first appeared, so key timings stay true once it's committed. */
  let composedAt: number[] = [];
  let idleTimer: ReturnType<typeof setTimeout> | undefined;

  // The page renders once per session; each keystroke touches only the spans it changed.
  function paint(index: number, display: MistakeDisplay = mistakeDisplay) {
    const span = spans[index];
    const char = session.chars[index];
    if (!span || !char) return;
    const state = session.states[index] ?? 'pending';
    span.dataset['s'] = state;
    const typed = session.typedAs[index];
    const showTyped =
      state === 'wrong' &&
      display === 'typed' &&
      typed !== undefined &&
      typed !== ' ' &&
      typed !== breakChar;
    span.textContent = char.kind === 'break' ? '' : showTyped ? typed : char.char;
  }

  function placeCaret(at = session.cursor) {
    if (!page) return;
    const atEnd = at >= session.chars.length;
    const span = spans[Math.min(at, spans.length - 1)];
    if (!span) return;
    spans.forEach((s) => {
      s.classList.remove('current');
    });
    if (!atEnd) span.classList.add('current');
    const box = page.getBoundingClientRect();
    const rect = span.getBoundingClientRect();
    const y = rect.top - box.top;
    const moved = y !== caret.y;
    caret = {
      x: (atEnd ? rect.right : rect.left) - box.left,
      y,
      width: Math.max(rect.width, 8),
      height: rect.height,
    };
    if (moved && session.started) online();
    if (moved) keepInView();
  }

  // Keeps the line being typed in the upper third of the window.
  function keepInView() {
    const scroller = page?.closest('.scroller');
    if (!(scroller instanceof HTMLElement) || !page) return;
    const lineTop = page.offsetTop + caret.y;
    scroller.scrollTo({ top: Math.max(0, lineTop - scroller.clientHeight / 3) });
  }

  function handle(result: InputResult) {
    if (result.kind === 'typed') {
      result.changed.forEach((i) => {
        paint(i);
      });
      // A letter UniKey hasn't finished ("a" for "ă") isn't a mistake yet, so it doesn't look it.
      clearPreview();
      previewed = session.unfinished();
      for (const index of previewed) {
        const span = spans[index];
        if (span) span.dataset['p'] = 'partial';
      }
    }
    if (result.kind === 'refused') {
      refused = result.word;
      setTimeout(() => (refused = undefined), 200);
    }
    placeCaret();
    wake();
    onresult(result);
  }

  function wake() {
    idle = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => (idle = true), 500);
  }

  function onbeforeinput(event: InputEvent) {
    const action = interpretInput(event.inputType, event.data, event.isComposing || composing);
    if (action.kind === 'compose') return;
    event.preventDefault();
    act(action);
  }

  function act(action: InputAction) {
    if (!accepting) return;
    const now = performance.now();
    if (action.kind === 'type') handle(session.type(action.text, now));
    else if (action.kind === 'delete') handle(session.deleteChar(now));
    else if (action.kind === 'delete-word') handle(session.deleteWord(now));
  }

  function oncompositionstart() {
    composing = true;
    composedAt = [];
  }

  // Vietnamese, Korean, Chinese and Japanese input methods hold a word or syllable until it's
  // committed (often by Space). Meanwhile the page shows it, judged letter by letter, so every
  // key gets an answer at once; nothing counts until it's committed.
  function oncompositionupdate(event: CompositionEvent) {
    if (!accepting) return;
    const now = performance.now();
    session.touch(now);
    clearPreview();
    const preview = session.preview(event.data);
    for (const [k, { index, mark }] of preview.marks.entries()) {
      const span = spans[index];
      if (span) span.dataset['p'] = mark;
      previewed.push(index);
      composedAt[k] ??= now;
    }
    composedAt.length = preview.marks.length;
    composingRest = preview.rest;
    placeCaret(preview.end);
    wake();
  }

  function clearPreview() {
    for (const index of previewed) delete spans[index]?.dataset['p'];
    previewed = [];
    composingRest = '';
  }

  function oncompositionend(event: CompositionEvent) {
    composing = false;
    clearPreview();
    if (field) field.value = '';
    if (accepting && event.data) handle(session.type(event.data, performance.now(), composedAt));
    else placeCaret();
    composedAt = [];
  }

  function onkeydown(event: KeyboardEvent) {
    // Keys an input method takes edit its own text, not the page. They're named "Process"
    // (Chromium) or "Unidentified" (WebKitGTK), the first one before composing starts.
    const imeKey =
      composing || event.isComposing || event.key === 'Process' || event.key === 'Unidentified';
    const key = interpretKey(event.key, event, imeKey);
    if (key) {
      event.preventDefault();
      act(key);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onescape();
    } else if (event.key === 'Tab') {
      event.preventDefault();
    } else if (event.repeat && event.key !== 'Backspace' && !imeKey) {
      // A held key would otherwise pour mistakes onto the page.
      event.preventDefault();
    }
  }

  function focus() {
    field?.focus({ preventScroll: true });
  }

  // Typing resumes where it was whenever the page takes keys again.
  $effect(() => {
    if (accepting) focus();
  });

  $effect(() => {
    if (!page) return;
    spans = [...page.querySelectorAll<HTMLElement>('[data-i]')];
    untrack(() => {
      session.chars.forEach((_, i) => {
        paint(i);
      });
      placeCaret();
      focus();
    });
    const observer = new ResizeObserver(() => {
      placeCaret();
    });
    observer.observe(page);
    return () => {
      observer.disconnect();
      clearTimeout(idleTimer);
    };
  });

  $effect(() => {
    const display = mistakeDisplay;
    untrack(() => {
      session.chars.forEach((_, i) => {
        paint(i, display);
      });
    });
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="page" bind:this={page} onclick={focus}>
  {#each blocks as block, b (b)}
    <p>
      {#each block.tokens as token, t (t)}
        {#if token.kind === 'word'}
          <span
            class={['word', { refused: refused === session.chars[token.indices[0] ?? 0]?.word }]}
          >
            {#each token.indices as i (i)}<span class="c" data-i={i} data-s={session.states[i]}>
                {session.chars[i]?.char}
              </span>{/each}
          </span>
        {:else if token.kind === 'space'}
          <span class="c space" data-i={token.index} data-s={session.states[token.index]}> </span>
        {:else}
          <span class="c break" data-i={token.index} data-s={session.states[token.index]}></span><br
          />
        {/if}
      {/each}
      {#if block.end !== undefined}<span
          class="c break"
          data-i={block.end}
          data-s={session.states[block.end]}
        ></span>{/if}
    </p>
  {/each}

  <div
    class={['caret', caretStyle, { smooth: smoothCaret, idle }]}
    style:transform="translate({caret.x}px, {caret.y}px)"
    style:--w="{caret.width}px"
    style:--h="{caret.height}px"
    aria-hidden="true"
  ></div>
  <!-- Above the line, because input methods open their list of choices under it. -->
  {#if composingRest}
    <span
      class="composing"
      style:transform="translate({caret.x}px, calc({caret.y}px - 100%))"
      aria-hidden="true"
    >
      {composingRest}
    </span>
  {/if}
  <!-- Off while paused or done: it keeps Tab for itself, so landing here would trap the keyboard. -->
  <textarea
    bind:this={field}
    class="field"
    disabled={!accepting}
    style:transform="translate({caret.x}px, {caret.y}px)"
    style:--x="{caret.x}px"
    style:--h="{caret.height}px"
    aria-label="Type the page"
    aria-describedby="leave-page"
    autocomplete="off"
    autocapitalize="off"
    spellcheck="false"
    {onbeforeinput}
    {oncompositionstart}
    {oncompositionupdate}
    {oncompositionend}
    {onkeydown}></textarea>
  <span id="leave-page" class="visually-hidden">Escape pauses, then Tab reaches the buttons.</span>
</div>

<style>
  .page {
    position: relative;
    max-width: var(--reading-measure);
    margin-inline: auto;
    font-family: var(--font-reading);
    font-size: var(--reading-size);
    line-height: var(--reading-leading);
    font-variant-numeric: normal;
    font-variant-ligatures: none;
    cursor: text;
  }

  p + p {
    margin-top: 0.9em;
  }

  .word {
    white-space: nowrap;
  }

  /* Inline-block only while shaking: atomic inlines add a line-break
     opportunity before the space, which would start lines with a space. */
  .word.refused {
    display: inline-block;
    animation: shake var(--duration-panel) var(--ease-out);
  }

  .c {
    color: var(--color-text-untyped);
    white-space: pre;
  }

  .c.space {
    white-space: pre-wrap;
  }

  .c[data-s='correct'],
  .c[data-s='corrected'],
  .c[data-s='skipped'] {
    color: var(--color-ink);
  }

  .c[data-s='wrong'] {
    color: var(--mistake-color);
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.18em;
  }

  /* Composed but not yet committed: underlined, as input methods mark it. */
  .c:global([data-p='right']),
  .c:global([data-p='partial']) {
    color: var(--color-ink);
    text-decoration: underline;
    text-decoration-color: var(--color-text-untyped);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.18em;
  }

  .c:global([data-p='open']) {
    text-decoration: underline;
    text-decoration-color: var(--color-text-untyped);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.18em;
  }

  .c:global([data-p='wrong']) {
    color: var(--mistake-color);
    text-decoration: underline;
    text-decoration-color: currentColor;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.18em;
  }

  .composing {
    position: absolute;
    top: 0;
    left: 0;
    margin-top: -0.2em;
    padding: 0.05em 0.35em;
    border-radius: 0.3em;
    background: var(--color-surface);
    color: var(--color-ink);
    font-size: 0.8em;
    white-space: pre;
    text-decoration: underline;
    text-underline-offset: 0.18em;
    pointer-events: none;
    box-shadow:
      0 0 0 1px var(--color-line),
      0 2px 6px var(--color-shadow);
  }

  .break.current::after,
  .break[data-s='wrong']::after {
    content: '↵';
    color: var(--color-text-untyped);
    padding-inline-start: 0.15em;
  }

  .break[data-s='wrong']::after {
    color: var(--mistake-color);
  }

  .caret {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
    background: var(--color-accent);
    width: 2px;
    height: var(--h);
  }

  .caret.smooth {
    transition: transform var(--duration-caret) var(--ease-out);
  }

  .caret.block {
    width: var(--w);
    opacity: 0.28;
  }

  .caret.underline {
    width: var(--w);
    height: 2px;
    margin-top: calc(var(--h) - 4px);
  }

  .caret.none {
    display: none;
  }

  .caret.idle {
    animation: blink 1s step-end infinite;
  }

  /* As tall as the line and wide enough for the text being composed: input methods open their list
     of choices right under the text in this field, and it mustn't cover the line being typed. */
  .field {
    position: absolute;
    top: 0;
    left: 0;
    width: max(1em, calc(100% - var(--x)));
    height: var(--h);
    padding: 0;
    border: 0;
    font: inherit;
    line-height: var(--h);
    white-space: pre;
    opacity: 0;
    resize: none;
    overflow: hidden;
    pointer-events: none;
  }

  @keyframes blink {
    50% {
      opacity: 0;
    }
  }

  @keyframes shake {
    25% {
      transform: translateX(-3px);
    }
    75% {
      transform: translateX(3px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .caret.idle,
    .word.refused {
      animation: none;
    }
  }
</style>
