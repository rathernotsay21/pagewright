import { describe, expect, it } from 'vitest';
import { fingerprint } from '../import/fingerprint';
import { readBook } from '../import/read-book';
import { createMemoryPlatform } from '../platform/memory';
import { addFile, type Reader } from './add';
import { firstWords, PastedText, pastedText } from './pasted.svelte';

const read: Reader = async (name, bytes) => ({
  hash: await fingerprint(bytes),
  result: await readBook(bytes, name),
});

const walking =
  'I wish to speak a word for Nature, for absolute freedom and wildness, as contrasted with a freedom and culture merely civil, to regard man as an inhabitant, or a part and parcel of Nature.';

/** A clipboard as a paste event brings it. */
function clipboard(data: Readonly<Record<string, string>>, files = false): DataTransfer {
  return {
    types: [...Object.keys(data), ...(files ? ['Files'] : [])],
    getData: (type: string) => data[type] ?? '',
  } as unknown as DataTransfer;
}

async function pastedAs(text: string, title = '', author = '') {
  const memory = createMemoryPlatform({ os: 'linux', settings: {} });
  const pasted = new PastedText(read);
  pasted.start(text);
  pasted.title = title;
  pasted.author = author;
  const added = await addFile(memory, read, pasted.file());
  if (added.kind === 'problem') throw new Error(added.reason);
  const loaded = await memory.loadBook(added.id);
  if (!loaded.ok || !loaded.value) throw new Error('not saved');
  return loaded.value;
}

describe('firstWords', () => {
  it('uses a short first line whole, without its full stop', () => {
    expect(firstWords('\n  Walking.\n\nI wish to speak')).toBe('Walking');
  });
  it('cuts a long line between words', () => {
    expect(firstWords(walking)).toBe('I wish to speak a word for Nature…');
    expect(firstWords('a'.repeat(80))).toBe(`${'a'.repeat(36)}…`);
  });
});

describe('pastedText', () => {
  it('takes text', () => {
    expect(pastedText(clipboard({ 'text/plain': 'Hello', 'text/html': '<b>Hello</b>' }))).toBe(
      'Hello',
    );
  });
  it('leaves pictures, copied files and blanks alone', () => {
    expect(pastedText(null)).toBeUndefined();
    expect(pastedText(clipboard({}, true))).toBeUndefined();
    expect(
      pastedText(clipboard({ 'text/plain': '/books/a.epub', 'text/uri-list': 'file:///a.epub' })),
    ).toBeUndefined();
    expect(pastedText(clipboard({ 'text/plain': ' \n' }))).toBeUndefined();
  });
});

describe('PastedText', () => {
  it('becomes a book with the title and author given', async () => {
    const book = await pastedAs(walking, ' Walking ', 'Henry David Thoreau');
    expect(book).toMatchObject({
      title: 'Walking',
      author: 'Henry David Thoreau',
      format: 'txt',
      sourcePath: null,
      chapters: [{ title: 'Walking', text: walking, skipped: false }],
    });
  });

  it('takes its first words as the title when none is given', async () => {
    const book = await pastedAs(walking);
    expect(book.title).toBe('I wish to speak a word for Nature...');
    expect(book.author).toBe('');
  });

  it('keeps the title and author a Project Gutenberg text brings', async () => {
    const text = `Title: Walking\nAuthor: Henry David Thoreau\n*** START OF THE PROJECT GUTENBERG EBOOK WALKING ***\n\n${walking}\n\n*** END OF THE PROJECT GUTENBERG EBOOK WALKING ***\n`;
    expect(await pastedAs(text)).toMatchObject({
      title: 'Walking',
      author: 'Henry David Thoreau',
    });
  });

  it('is another book under another name, and the same one under the same name', async () => {
    const memory = createMemoryPlatform({ os: 'linux', settings: {} });
    const add = async (title: string) => {
      const pasted = new PastedText(read);
      pasted.start(walking);
      pasted.title = title;
      const added = await addFile(memory, read, pasted.file());
      return added.kind;
    };
    expect(await add('')).toBe('added');
    expect(await add('Walking')).toBe('added');
    expect(await add('Walking')).toBe('existing');
    expect(await add('')).toBe('existing');
  });

  it('counts the pages and words the book will have', async () => {
    const pasted = new PastedText(read);
    pasted.start(Array.from({ length: 10 }, () => walking).join('\n\n'));
    await pasted.measure();
    expect(pasted.read?.words).toBe(10 * walking.split(' ').length);
    expect(pasted.pages('standard')).toBe(2);
    expect(pasted.pages('short')).toBeGreaterThan(2);
  });

  it('has no pages without letters', async () => {
    const pasted = new PastedText(read);
    pasted.start('12 34');
    await pasted.measure();
    expect(pasted.pages('standard')).toBe(0);
  });
});
