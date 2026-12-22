<script lang="ts">
  import { untrack } from 'svelte';
  import type { PageLength } from '../import/paginate';
  import Dialog from '../ui/Dialog.svelte';
  import { pastedText, type PastedText } from './pasted.svelte';

  interface Props {
    open: boolean;
    pasted: PastedText;
    pageLength: PageLength;
    onadd: (then: 'show' | 'type') => void;
    onclose: () => void;
  }

  let { open, pasted, pageLength, onadd, onclose }: Props = $props();
  let titleField: HTMLInputElement | undefined = $state();
  let textField: HTMLTextAreaElement | undefined = $state();

  // With its text in place the book only wants a name; an empty window wants the text.
  $effect(() => {
    if (open) untrack(() => (pasted.text ? titleField : textField)?.focus());
  });

  // The first count comes at once; while the text is being typed or edited, after a pause.
  $effect(() => {
    if (!open || !pasted.text) return;
    const timer = setTimeout(() => void pasted.measure(), untrack(() => pasted.read) ? 250 : 0);
    return () => {
      clearTimeout(timer);
    };
  });

  const read = $derived(pasted.text ? pasted.read : undefined);
  const pages = $derived(read ? pasted.pages(pageLength) : 0);
  const counted = (count: number, one: string) =>
    `${count.toLocaleString('en-US')} ${one}${count === 1 ? '' : 's'}`;
</script>

<Dialog title="Paste text as a book" {open} {onclose} page>
  <div class="fields">
    <input
      bind:this={titleField}
      bind:value={pasted.title}
      class="title"
      type="text"
      aria-label="Title"
      placeholder={read?.title ?? 'Title'}
      autocomplete="off"
      spellcheck="false"
    />
    <input
      bind:value={pasted.author}
      class="author"
      type="text"
      aria-label="Author, optional"
      placeholder={read?.author ? read.author : 'Author (optional)'}
      autocomplete="off"
      spellcheck="false"
    />
    <textarea
      bind:this={textField}
      bind:value={pasted.text}
      aria-label="Text"
      placeholder="Paste or type your text here"
      spellcheck="false"
      onpaste={(event) => {
        // Filling an empty window ends up like pasting on the Library: the title comes next.
        const text = pasted.text ? undefined : pastedText(event.clipboardData);
        if (text === undefined) return;
        event.preventDefault();
        pasted.text = text;
        if (!pasted.title) titleField?.focus();
      }}></textarea>
  </div>
  <div class="foot">
    <p>{pages > 0 && read ? `${counted(pages, 'page')}, ${counted(read.words, 'word')}` : ''}</p>
    <button
      type="button"
      class="cancel"
      onclick={() => {
        pasted.start();
        onclose();
      }}
    >
      Cancel
    </button>
    <button
      type="button"
      class="add"
      disabled={pages === 0}
      onclick={() => {
        onadd('show');
      }}
    >
      Add to library
    </button>
    <button
      type="button"
      class="type"
      disabled={pages === 0}
      onclick={() => {
        onadd('type');
      }}
    >
      Start typing
    </button>
  </div>
</Dialog>

<style>
  .fields {
    display: grid;
    padding: 40px 0 0 56px;
  }

  input,
  textarea {
    min-width: 0;
    border: 0;
    padding: 0;
    outline: none;
    background: transparent;
    color: var(--color-ink);
    font-family: inherit;
  }

  input {
    margin-right: 56px;
  }

  input::placeholder,
  textarea::placeholder {
    color: var(--color-text-untyped);
    opacity: 1;
  }

  input:placeholder-shown {
    text-overflow: ellipsis;
  }

  .title {
    border-bottom: 2px solid var(--color-line);
    padding-bottom: 6px;
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 600;
    line-height: 1.3;
  }

  /* The line under the title is the field's focus ring. */
  .title:focus {
    border-color: var(--color-accent);
  }

  .author {
    margin-top: 10px;
    color: var(--color-text-secondary);
    font-size: var(--text-md);
    line-height: 22px;
  }

  textarea {
    height: clamp(200px, calc(100vh - 400px), 480px);
    margin-top: var(--space-5);
    /* The scroll bar sits near the window's edge, clear of the text. */
    margin-right: var(--space-2);
    padding-right: var(--space-7);
    padding-bottom: var(--space-4);
    font-family: var(--font-reading);
    font-size: var(--text-lg);
    line-height: 30px;
    resize: none;
  }

  .foot {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-5) var(--space-4) 56px;
    border-top: 1px solid var(--color-line);
  }

  .foot p {
    flex: 1;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  button {
    border: 0;
    border-radius: var(--radius-md);
    padding: 6px var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 24px;
  }

  button:disabled {
    opacity: 0.5;
  }

  .cancel {
    background: transparent;
    color: var(--color-text-secondary);
  }

  .add {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }

  .type {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }
</style>
