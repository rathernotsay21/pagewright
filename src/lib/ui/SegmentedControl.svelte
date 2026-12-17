<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: readonly T[];
    labels: Record<T, string>;
    value: T;
    onchange: (value: T) => void;
  }

  let { label, options, labels, value, onchange }: Props = $props();

  // Arrow keys move the selection, as in a native segmented control.
  function onkeydown(event: KeyboardEvent) {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (offset === 0) return;
    event.preventDefault();
    const index = options.indexOf(value);
    const next = options[(index + offset + options.length) % options.length];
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

<div class="segments" role="radiogroup" aria-label={label} tabindex="-1" {onkeydown}>
  {#each options as option (option)}
    <button
      type="button"
      role="radio"
      aria-checked={option === value}
      tabindex={option === value ? 0 : -1}
      onclick={() => {
        onchange(option);
      }}
    >
      {labels[option]}
    </button>
  {/each}
</div>

<style>
  .segments {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  button {
    border: 0;
    border-radius: var(--radius-sm);
    padding: var(--space-1) var(--space-3);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 20px;
    white-space: nowrap;
    transition:
      background-color var(--duration-quick) var(--ease-out),
      color var(--duration-quick) var(--ease-out);
  }

  button:hover {
    color: var(--color-ink);
  }

  button[aria-checked='true'] {
    background: var(--color-surface);
    color: var(--color-ink);
    box-shadow: 0 1px 2px var(--color-shadow);
  }
</style>
