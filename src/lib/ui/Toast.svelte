<script lang="ts">
  interface Props {
    message: string;
    /** A button beside the message, such as Undo. */
    action?: { readonly label: string; readonly run: () => void } | undefined;
    /** A close button, for a note that stays until it is closed. */
    onclose?: (() => void) | undefined;
    /** A bar under the message, 0 to 100; null while the amount isn't known yet. */
    progress?: number | null | undefined;
  }

  let { message, action, onclose, progress }: Props = $props();
</script>

<div class={['toast', { stacked: progress !== undefined }]} role="status">
  <span>{message}</span>
  {#if action}
    <button type="button" class="action" onclick={action.run}>{action.label}</button>
  {/if}
  {#if onclose}
    <button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
  {/if}
  {#if progress !== undefined}
    <span class={['bar', { waiting: progress === null }]} aria-hidden="true">
      <span style:width="{progress ?? 100}%"></span>
    </span>
  {/if}
</div>

<style>
  /* The same bar as the Library's Undo after removing a book. */
  .toast {
    position: fixed;
    bottom: var(--space-5);
    left: 50%;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-height: 32px;
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-ink);
    color: var(--color-page);
    font-size: var(--text-sm);
    box-shadow: 0 8px 24px var(--color-shadow);
    transform: translateX(-50%);
  }

  .toast:not(:has(button)) {
    padding-right: var(--space-4);
  }

  .toast:has(.close) {
    gap: var(--space-1);
  }

  .toast:has(.close) > span:first-child {
    margin-right: var(--space-3);
  }

  .toast button {
    padding: var(--space-1) var(--space-3);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-page);
    font: inherit;
  }

  .action {
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .close {
    font-size: var(--text-md);
    line-height: 1;
    opacity: 0.65;
  }

  .close:hover {
    opacity: 1;
  }

  /* A download: the message over a thin bar. */
  .stacked {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
    min-width: 240px;
    padding: var(--space-3) var(--space-4);
  }

  .bar {
    display: block;
    height: 4px;
    border-radius: 2px;
    overflow: hidden;
    background: color-mix(in srgb, var(--color-page) 22%, transparent);
  }

  .bar span {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: color-mix(in srgb, var(--color-accent) 55%, var(--color-page));
    transition: width var(--duration-panel) var(--ease-out);
  }

  .waiting span {
    opacity: 0.35;
  }
</style>
