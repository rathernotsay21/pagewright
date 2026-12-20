<script lang="ts">
  import type { Attachment } from 'svelte/attachments';
  import GeneratedCover from './GeneratedCover.svelte';

  interface Props {
    title: string;
    author: string;
    /** An object URL of the book's own cover, if it has one. */
    src: string | undefined;
    /**
     * The book has a cover that hasn't been read yet: show a plain card until it comes,
     * not a made-up cover that the real one would then replace.
     */
    waiting?: boolean;
    /** Share of the book typed, 0 to 1; a thin line along the bottom shows it. */
    progress?: number;
  }

  let { title, author, src, waiting = false, progress = 0 }: Props = $props();
  let broken = $state(false);
  /** The picture has drawn; it fades in rather than popping onto the card. */
  let drawn = $state(false);
  /** It was ready before it showed (read ahead, or seen before), so there's nothing to fade. */
  let ready = $state(false);

  const checkReady: Attachment<HTMLImageElement> = (image) => {
    if (image.complete && image.naturalWidth > 0) {
      ready = true;
      drawn = true;
    }
  };
</script>

<span class="cover">
  {#if src && !broken}
    <img
      {src}
      alt=""
      class:drawn
      class:ready
      {@attach checkReady}
      onload={() => {
        drawn = true;
      }}
      onerror={() => {
        broken = true;
      }}
    />
  {:else if !waiting || broken}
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
    opacity: 0;
    transition: opacity var(--duration-glide) var(--ease-out);
  }

  img.drawn {
    opacity: 1;
  }

  img.ready {
    transition: none;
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
