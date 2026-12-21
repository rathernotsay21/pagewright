<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
  import Clock from '@lucide/svelte/icons/clock';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import LibraryIcon from '@lucide/svelte/icons/library';
  import { sectionLabels, sections, type Section } from './commands';

  interface Props {
    value: Section;
    onchange: (section: Section) => void;
  }

  let { value, onchange }: Props = $props();

  const icons = {
    library: LibraryIcon,
    recent: Clock,
    classics: BookOpen,
    test: Keyboard,
    stats: ChartNoAxesColumn,
  } as const;

  const index = $derived(sections.indexOf(value));

  // Arrow keys move the selection, as in a native segmented control.
  function onkeydown(event: KeyboardEvent) {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (offset === 0) return;
    event.preventDefault();
    const next = sections[(index + offset + sections.length) % sections.length];
    if (next === undefined) return;
    onchange(next);
    const group = event.currentTarget;
    if (group instanceof HTMLElement) {
      requestAnimationFrame(() =>
        group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(),
      );
    }
  }
</script>

<!-- One tile sits behind the chosen section and glides to the next one. -->
<div
  class="tabs"
  role="radiogroup"
  aria-label="Sections"
  tabindex="-1"
  style:--index={index}
  {onkeydown}
>
  <span class="tile" aria-hidden="true"></span>
  {#each sections as section (section)}
    {const Icon = $derived(icons[section])}
    <button
      type="button"
      role="radio"
      aria-checked={section === value}
      tabindex={section === value ? 0 : -1}
      onclick={() => {
        onchange(section);
      }}
    >
      <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
      <span class="label">{sectionLabels[section]}</span>
    </button>
  {/each}
</div>

<style>
  .tabs {
    --tab-width: 88px;
    --tab-gap: 4px;
    position: relative;
    display: flex;
    gap: var(--tab-gap);
  }

  .tile {
    position: absolute;
    inset-block: 0;
    left: 0;
    width: var(--tab-width);
    border-radius: var(--radius-lg);
    background: var(--color-accent-soft);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 14%, transparent),
      0 1px 2px var(--color-shadow);
    transform: translateX(calc(var(--index) * (var(--tab-width) + var(--tab-gap))));
    transition: transform var(--duration-glide) var(--ease-glide);
  }

  button {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: var(--tab-width);
    height: 52px;
    border: 0;
    border-radius: var(--radius-lg);
    background: transparent;
    color: var(--color-text-secondary);
    transition: color var(--duration-panel) var(--ease-out);
  }

  button:hover {
    color: var(--color-ink);
  }

  button[aria-checked='true'] {
    color: var(--color-accent);
  }

  .label {
    font-size: var(--text-xs);
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
  }

  button[aria-checked='true'] .label {
    font-weight: 600;
  }
</style>
