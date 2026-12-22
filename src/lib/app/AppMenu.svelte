<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import MenuIcon from '@lucide/svelte/icons/menu';
  import IconButton from '../ui/IconButton.svelte';
  import { commandLabels, type Command } from './commands';
  import { describeShortcut, shortcutFor } from './shortcuts';
  import type { OS } from '../platform/types';

  interface Props {
    os: OS;
    /** Whether Dark mode is on, shown as a check beside it. */
    darkMode: boolean;
    onselect: (command: Command) => void;
  }

  let { os, darkMode, onselect }: Props = $props();
  let open = $state(false);
  let menu: HTMLElement | undefined = $state();
  let root: HTMLElement | undefined = $state();

  // Linux apps keep their menu in a toolbar button instead of a menu bar. The button shows only
  // outside a page being typed, so text size and page moves live in the typing bar and shortcuts.
  const groups: readonly (readonly Command[])[] = [
    ['import-books', 'paste-text', 'add-library-folder', 'find'],
    ['show-library', 'show-recent', 'show-classics', 'show-test', 'show-stats'],
    ['toggle-dark-mode', 'toggle-fullscreen'],
    ['show-settings', 'show-shortcuts', 'show-about'],
    ['quit'],
  ];

  function items(): HTMLElement[] {
    return menu
      ? [...menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')]
      : [];
  }

  function choose(command: Command) {
    open = false;
    // Focus goes back to the menu button first, so a dialog the command opens returns it there.
    root?.querySelector<HTMLElement>('button')?.focus();
    onselect(command);
  }

  function onmenukeydown(event: KeyboardEvent) {
    const list = items();
    const index = list.findIndex((item) => item === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: list.length - 1,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      list[(target + list.length) % list.length]?.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      open = false;
      root?.querySelector<HTMLElement>('button')?.focus();
    }
  }

  $effect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onpointerdown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root?.contains(event.target)) open = false;
    };
    window.addEventListener('pointerdown', onpointerdown);
    return () => {
      window.removeEventListener('pointerdown', onpointerdown);
    };
  });
</script>

<div class="app-menu" bind:this={root}>
  <IconButton
    label="Menu"
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => {
      open = !open;
    }}
  >
    <MenuIcon size={18} strokeWidth={1.75} />
  </IconButton>

  {#if open}
    <div class="menu" role="menu" tabindex="-1" bind:this={menu} onkeydown={onmenukeydown}>
      {#each groups as group, groupIndex (groupIndex)}
        {#if groupIndex > 0}<div class="separator" role="separator"></div>{/if}
        {#each group as command (command)}
          {const shortcut = $derived(shortcutFor(command, os))}
          {#if command === 'toggle-dark-mode'}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={darkMode}
              tabindex="-1"
              onclick={() => {
                choose(command);
              }}
            >
              <span>{commandLabels[command]}</span>
              {#if darkMode}<Check size={16} strokeWidth={2} aria-hidden="true" />{/if}
            </button>
          {:else}
            <button
              type="button"
              role="menuitem"
              tabindex="-1"
              onclick={() => {
                choose(command);
              }}
            >
              <span>{commandLabels[command]}</span>
              {#if shortcut}<kbd>{describeShortcut(shortcut, os)}</kbd>{/if}
            </button>
          {/if}
        {/each}
      {/each}
    </div>
  {/if}
</div>

<style>
  .app-menu {
    position: relative;
  }

  .menu {
    position: absolute;
    top: calc(100% + var(--space-1));
    right: 0;
    z-index: 10;
    min-width: 240px;
    padding: var(--space-1);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 8px 28px var(--color-shadow);
    animation: appear var(--duration-quick) var(--ease-out);
  }

  button {
    display: flex;
    width: 100%;
    justify-content: space-between;
    gap: var(--space-5);
    border: 0;
    border-radius: var(--radius-sm);
    padding: 6px var(--space-3);
    background: transparent;
    font-size: var(--text-md);
    text-align: start;
  }

  button:hover,
  button:focus {
    outline: none;
    background: var(--color-accent-soft);
  }

  kbd {
    font: inherit;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .separator {
    height: 1px;
    margin: var(--space-1) var(--space-2);
    background: var(--color-line);
  }

  @keyframes appear {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
