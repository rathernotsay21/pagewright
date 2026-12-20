<script lang="ts">
  import AppMenu from './AppMenu.svelte';
  import SectionTabs from './SectionTabs.svelte';
  import type { Command, Section } from './commands';
  import type { OS } from '../platform/types';

  interface Props {
    os: OS;
    menuBar: boolean;
    section: Section;
    darkMode: boolean;
    onsection: (section: Section) => void;
    oncommand: (command: Command) => void;
  }

  let { os, menuBar, section, darkMode, onsection, oncommand }: Props = $props();
</script>

<!-- The empty toolbar area moves the window, as a title bar would. -->
<header class="toolbar" data-tauri-drag-region>
  <div class="start" data-tauri-drag-region>
    <span class="name" data-tauri-drag-region>Pagewright</span>
  </div>
  <nav aria-label="Sections">
    <SectionTabs value={section} onchange={onsection} />
  </nav>
  <div class="end" data-tauri-drag-region>
    {#if !menuBar}
      <AppMenu {os} {darkMode} onselect={oncommand} />
    {/if}
  </div>
</header>

<style>
  .toolbar {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    height: var(--app-toolbar-height);
    padding-inline: calc(var(--space-5) + var(--toolbar-inset-start)) var(--space-3);
    border-bottom: 1px solid var(--color-line);
    background: var(--color-page);
  }

  .name {
    font-family: var(--font-display);
    font-size: var(--text-lg);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .end {
    display: flex;
    justify-content: flex-end;
  }
</style>
