<script lang="ts">
  import SegmentedControl from '../ui/SegmentedControl.svelte';
  import AppMenu from './AppMenu.svelte';
  import { sectionLabels, sections, type Command, type Section } from './commands';
  import type { OS } from '../platform/types';

  interface Props {
    os: OS;
    menuBar: boolean;
    section: Section;
    onsection: (section: Section) => void;
    oncommand: (command: Command) => void;
  }

  let { os, menuBar, section, onsection, oncommand }: Props = $props();
</script>

<!-- The empty toolbar area moves the window, as a title bar would. -->
<header class="toolbar" data-tauri-drag-region>
  <div class="start" data-tauri-drag-region>
    {#if os === 'macos'}
      <!-- The Mac title is hidden to make room for the toolbar; Linux shows it in the system title bar. -->
      <span class="name" data-tauri-drag-region>Pagewright</span>
    {/if}
  </div>
  <nav aria-label="Sections">
    <SegmentedControl
      label="Sections"
      options={sections}
      labels={sectionLabels}
      value={section}
      onchange={onsection}
    />
  </nav>
  <div class="end" data-tauri-drag-region>
    {#if !menuBar}
      <AppMenu {os} onselect={oncommand} />
    {/if}
  </div>
</header>

<style>
  .toolbar {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    height: var(--toolbar-height);
    padding-inline: calc(var(--space-4) + var(--toolbar-inset-start)) var(--space-3);
    border-bottom: 1px solid var(--color-line);
    background: var(--color-page);
  }

  .name {
    font-size: var(--text-md);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .end {
    display: flex;
    justify-content: flex-end;
  }
</style>
