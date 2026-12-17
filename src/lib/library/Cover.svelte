<script lang="ts">
  import GeneratedCover from './GeneratedCover.svelte';

  interface Props {
    title: string;
    author: string;
    /** An object URL of the book's own cover, if it has one. */
    src: string | undefined;
    /** Share of the book typed, 0 to 1; a thin line along the bottom shows it. */
    progress?: number;
  }

  let { title, author, src, progress = 0 }: Props = $props();
  let broken = $state(false);
</script>

<span class="cover">
  {#if src && !broken}
    <img
      {src}
      alt=""
      onerror={() => {
        broken = true;
      }}
    />
  {:else}
    <GeneratedCover {title} {author} />
  {/if}
  {#if progress > 0}
    <span class="progress" aria-hidden="true">
      <span style:width="{Math.max(3, Math.min(100, progress * 100))}%"></span>
    </span>
  {/if}
</span>

<style>
  .cover {
    position: relative;
    display: block;
    aspect-ratio: 2 / 3;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--color-surface-sunken);
    box-shadow:
      0 1px 2px var(--color-shadow),
      0 6px 16px var(--color-shadow);
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .progress {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 4px;
    background: rgb(0 0 0 / 35%);
  }

  .progress span {
    display: block;
    height: 100%;
    background: var(--color-accent);
  }
</style>
