<script lang="ts">
  import { coverColors, titleSize } from './covers';

  interface Props {
    title: string;
    author: string;
  }

  let { title, author }: Props = $props();
  const colors = $derived(coverColors(title, author));
</script>

<!-- A typographic cover for books that come without one. -->
<div
  class="cover"
  style:--cloth={colors.cloth}
  style:--ink={colors.ink}
  data-size={titleSize(title)}
  aria-hidden="true"
>
  <div class="face">
    <span class="rule"></span>
    <span class="title">{title}</span>
    {#if author}<span class="author">{author}</span>{/if}
  </div>
</div>

<style>
  /* The cover is the container, so its face can size type to the cover's width. */
  .cover {
    container-type: inline-size;
    width: 100%;
    height: 100%;
  }

  .face {
    display: flex;
    flex-direction: column;
    gap: 6cqi;
    width: 100%;
    height: 100%;
    padding: 12cqi 10cqi;
    background: var(--cloth);
    color: var(--ink);
    font-family: 'Literata', Georgia, serif;
    text-align: left;
    overflow: hidden;
  }

  .rule {
    width: 28cqi;
    height: 2px;
    background: currentcolor;
    opacity: 0.7;
  }

  .title {
    font-size: 14cqi;
    font-weight: 600;
    line-height: 1.12;
    overflow-wrap: anywhere;
    hyphens: auto;
    text-wrap: balance;
  }

  [data-size='medium'] .title {
    font-size: 11cqi;
  }

  [data-size='small'] .title {
    font-size: 8.5cqi;
  }

  .author {
    margin-top: auto;
    font-size: 7.5cqi;
    letter-spacing: 0.02em;
    opacity: 0.92;
  }
</style>
