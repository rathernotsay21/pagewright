<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import SegmentedControl from '../../lib/ui/SegmentedControl.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import {
    breakKeys,
    caretStyles,
    errorModes,
    idleSeconds,
    mistakeDisplays,
    pageLengths,
    readingFonts,
    readingSizes,
    statsRates,
    stepReadingSize,
    themeFonts,
    themeLooks,
    themes,
    type CaretStyle,
    type MistakeDisplay,
    type ReadingFont,
    type StatsRate,
    type SettingKey,
    type Settings,
    type Theme,
  } from '../../lib/app/settings';
  import type { BreakKey, ErrorMode } from '../../lib/engine/session';
  import type { PageLength } from '../../lib/import/paginate';

  interface Props {
    settings: Settings;
    started: boolean;
    onchange: <K extends SettingKey>(key: K, value: Settings[K]) => void;
  }

  let { settings, started, onchange }: Props = $props();

  const fontOptions = Object.entries(readingFonts) as [ReadingFont, { label: string }][];
  const idleLabels = { 3: '3 s', 5: '5 s', 10: '10 s' } as const;
  /** Everything past the caret is tucked away until asked for, to keep the panel short. */
  let advanced = $state(false);
  let themesOpen = $state(false);
  const forcedFont = $derived(themeFonts[settings.theme]);

  /** Arrow keys move the choice through the swatches, like any radio group. */
  function onThemeKey(event: KeyboardEvent, theme: Theme) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = themes[(themes.indexOf(theme) + step + themes.length) % themes.length];
    if (next === undefined) return;
    onchange('theme', next);
    const group = (event.currentTarget as HTMLElement).parentElement;
    group?.querySelector<HTMLElement>(`[data-theme-choice='${next}']`)?.focus();
  }
</script>

<div class="settings">
  <section aria-labelledby="look">
    <h3 id="look">Look</h3>
    <label class="row">
      <span>Font</span>
      <select
        value={settings.readingFont}
        onchange={(event) => {
          const chosen = fontOptions.find(([key]) => key === event.currentTarget.value);
          if (chosen) onchange('readingFont', chosen[0]);
        }}
      >
        {#each fontOptions as [key, font] (key)}
          <option value={key}>{font.label}</option>
        {/each}
      </select>
    </label>
    {#if forcedFont}
      <p class="note">
        The {themeLooks[settings.theme].label} theme types in {readingFonts[forcedFont].label}.
      </p>
    {/if}
    <div class="row">
      <span id="text-size">Text size</span>
      <div class="stepper" role="group" aria-labelledby="text-size">
        <button
          type="button"
          aria-label="Smaller text"
          disabled={settings.readingSize <= readingSizes.min}
          onclick={() => {
            onchange('readingSize', stepReadingSize(settings.readingSize, 'smaller'));
          }}
        >
          A−
        </button>
        <output aria-live="polite">{settings.readingSize}</output>
        <button
          type="button"
          aria-label="Bigger text"
          disabled={settings.readingSize >= readingSizes.max}
          onclick={() => {
            onchange('readingSize', stepReadingSize(settings.readingSize, 'bigger'));
          }}
        >
          A+
        </button>
      </div>
    </div>
    <div class="row">
      <span>Page length</span>
      <SegmentedControl
        label="Page length"
        options={pageLengths}
        labels={{ short: 'Short', standard: 'Standard', long: 'Long' }}
        value={settings.pageLength}
        onchange={(value: PageLength) => {
          onchange('pageLength', value);
        }}
      />
    </div>
    <div class="row">
      <span>Caret</span>
      <SegmentedControl
        label="Caret"
        options={caretStyles}
        labels={{ line: 'Line', block: 'Block', underline: 'Underline', none: 'None' }}
        value={settings.caretStyle}
        onchange={(value: CaretStyle) => {
          onchange('caretStyle', value);
        }}
      />
    </div>
    <button
      type="button"
      class="disclosure"
      aria-expanded={themesOpen}
      aria-controls="theme-settings"
      onclick={() => {
        themesOpen = !themesOpen;
      }}
    >
      <ChevronRight size={16} strokeWidth={2} />
      <span>Themes</span>
    </button>
    {#if themesOpen}
      <div id="theme-settings" class="themes" role="radiogroup" aria-label="Theme">
        {#each themes as theme (theme)}
          {@const look = themeLooks[theme]}
          <button
            type="button"
            role="radio"
            class="theme"
            data-theme-choice={theme}
            aria-checked={settings.theme === theme}
            tabindex={settings.theme === theme ? 0 : -1}
            onclick={() => {
              onchange('theme', theme);
            }}
            onkeydown={(event) => {
              onThemeKey(event, theme);
            }}
          >
            <span
              class="swatch"
              class:mono={theme in themeFonts}
              style:background={look.page}
              style:color={look.ink}
              aria-hidden="true"
            >
              Aa
            </span>
            <span class="name">{look.label}{theme === themes[0] ? ' (default)' : ''}</span>
          </button>
        {/each}
      </div>
    {/if}
    <button
      type="button"
      class="disclosure"
      aria-expanded={advanced}
      aria-controls="advanced-settings"
      onclick={() => {
        advanced = !advanced;
      }}
    >
      <ChevronRight size={16} strokeWidth={2} />
      <span>Advanced</span>
    </button>
  </section>

  {#if advanced}
    <div id="advanced-settings" class="advanced">
      <section aria-labelledby="display">
        <h3 id="display">Display</h3>
        <Toggle
          label="Smooth caret"
          checked={settings.smoothCaret}
          onchange={(value: boolean) => {
            onchange('smoothCaret', value);
          }}
        />
        <div class="row">
          <span>Live stats</span>
          <SegmentedControl
            label="Live stats"
            options={statsRates}
            labels={{ word: 'Each word', line: 'Each line', page: 'End of page', off: 'Hidden' }}
            value={settings.statsRate}
            onchange={(value: StatsRate) => {
              onchange('statsRate', value);
            }}
          />
        </div>
        <div class="row">
          <span>Mistakes show</span>
          <SegmentedControl
            label="Mistakes show"
            options={mistakeDisplays}
            labels={{ typed: 'What I typed', expected: 'The book’s letter' }}
            value={settings.mistakeDisplay}
            onchange={(value: MistakeDisplay) => {
              onchange('mistakeDisplay', value);
            }}
          />
        </div>
        <Toggle
          label="Color-blind-safe mistake color"
          checked={settings.colorblindMistakes}
          onchange={(value: boolean) => {
            onchange('colorblindMistakes', value);
          }}
        />
      </section>

      <section aria-labelledby="rules">
        <h3 id="rules">Rules</h3>
        {#if started}<p class="note">Changes here start with the next page.</p>{/if}
        <div class="row">
          <span>Mistakes</span>
          <SegmentedControl
            label="Mistakes"
            options={errorModes}
            labels={{ free: 'Move on', 'fix-words': 'Fix each word', stop: 'Stop until right' }}
            value={settings.errorMode}
            onchange={(value: ErrorMode) => {
              onchange('errorMode', value);
            }}
          />
        </div>
        <div class="row">
          <span>New paragraph</span>
          <SegmentedControl
            label="New paragraph"
            options={breakKeys}
            labels={{ return: 'Return', space: 'Space' }}
            value={settings.breakKey}
            onchange={(value: BreakKey) => {
              onchange('breakKey', value);
            }}
          />
        </div>
        <Toggle
          label="Accept letters without accents"
          checked={settings.ignoreAccents}
          onchange={(value: boolean) => {
            onchange('ignoreAccents', value);
          }}
        />
        <Toggle
          label="Ignore capitalization"
          checked={settings.ignoreCase}
          onchange={(value: boolean) => {
            onchange('ignoreCase', value);
          }}
        />
        <Toggle
          label="Skip punctuation"
          checked={settings.skipPunctuation}
          onchange={(value: boolean) => {
            onchange('skipPunctuation', value);
          }}
        />
        <div class="row">
          <span>Timer pauses after</span>
          <SegmentedControl
            label="Timer pauses after"
            options={idleSeconds.map(String) as `${(typeof idleSeconds)[number]}`[]}
            labels={idleLabels}
            value={`${settings.idleSeconds}`}
            onchange={(value: string) => {
              const seconds = idleSeconds.find((s) => `${s}` === value);
              if (seconds !== undefined) onchange('idleSeconds', seconds);
            }}
          />
        </div>
        <Toggle
          label="Start the next page automatically"
          checked={settings.autoNextPage}
          onchange={(value: boolean) => {
            onchange('autoNextPage', value);
          }}
        />
      </section>
    </div>
  {/if}
</div>

<style>
  .settings {
    display: grid;
    gap: var(--space-5);
    width: 440px;
    max-height: calc(100vh - 120px);
    /* Rows wrap rather than scroll sideways; the gutter keeps room for the vertical scroll bar. */
    overflow: hidden auto;
    scrollbar-gutter: stable;
    padding: var(--space-4) var(--space-5) var(--space-5);
  }

  section {
    display: grid;
    gap: var(--space-3);
  }

  h3 {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--color-text-secondary);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
  }

  /* A control too wide to sit beside its name moves under it, still at the right. */
  .row > :global(:last-child) {
    margin-left: auto;
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: 2px;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .stepper button {
    min-width: 36px;
    height: 28px;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-ink);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .stepper button:not(:disabled):hover {
    background: var(--color-surface);
  }

  .stepper button:disabled {
    opacity: 0.4;
  }

  output {
    min-width: 28px;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  select {
    font: inherit;
    font-size: var(--text-sm);
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-ink);
  }

  .disclosure {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    justify-self: start;
    margin-top: var(--space-1);
    padding: var(--space-1) var(--space-2) var(--space-1) 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .disclosure:hover {
    color: var(--color-ink);
  }

  .disclosure :global(svg) {
    transition: transform 120ms ease;
  }

  .disclosure[aria-expanded='true'] :global(svg) {
    transform: rotate(90deg);
  }

  .themes {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: var(--space-2);
  }

  .theme {
    display: grid;
    align-content: start;
    justify-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-xs);
  }

  .theme:hover,
  .theme[aria-checked='true'] {
    color: var(--color-ink);
  }

  .swatch {
    display: grid;
    place-items: center;
    width: 56px;
    height: 40px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    font-family: var(--font-ui);
    font-size: var(--text-md);
    font-weight: 600;
  }

  .swatch.mono {
    font-family: 'JetBrains Mono', monospace;
  }

  .theme[aria-checked='true'] .swatch {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }

  .name {
    text-align: center;
    line-height: 1.2;
  }

  .advanced {
    display: grid;
    gap: var(--space-5);
  }

  .note {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }
</style>
