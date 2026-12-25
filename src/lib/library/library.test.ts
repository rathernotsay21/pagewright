import { describe, expect, it } from 'vitest';
import { fixture } from '../import/fixtures';
import { fingerprint } from '../import/fingerprint';
import { makeMobi } from '../import/mobi-maker';
import { readBook } from '../import/read-book';
import { createMemoryPlatform } from '../platform/memory';
import type { BookFile } from '../platform/types';
import { addFile, type Reader } from './add';
import { readingPages, samePlace } from './reading';
import { Shelf } from './shelf.svelte';

const read: Reader = async (name, bytes) => ({
  hash: await fingerprint(bytes),
  result: await readBook(bytes, name),
});

function fileOf(name: string, bytes = fixture(name)): BookFile {
  return {
    name,
    path: `/books/${name}`,
    read: () => Promise.resolve({ ok: true, value: bytes.slice() }),
  };
}

const platform = () => createMemoryPlatform({ os: 'linux', settings: {} });

describe('addFile', () => {
  it('adds a book once and returns the same book when the file is added again', async () => {
    const memory = platform();
    const first = await addFile(memory, read, fileOf('alice-epub3.epub'));
    expect(first).toMatchObject({ kind: 'added', title: "Alice's Adventures in Wonderland" });
    const again = await addFile(memory, read, fileOf('alice-epub3.epub'));
    expect(again).toMatchObject({ kind: 'existing' });
    expect(again.kind !== 'problem' && first.kind !== 'problem' && again.id === first.id).toBe(
      true,
    );
    const listed = await memory.listBooks();
    expect(listed.ok && listed.value.length).toBe(1);
  });

  it('leaves out a placeholder cover when asked, so the book gets a generated one', async () => {
    const coverOf = async (plainCover: boolean) => {
      const memory = platform();
      const added = await addFile(memory, read, {
        ...fileOf('alice-epub3.epub'),
        about: { plainCover },
      });
      if (added.kind === 'problem') throw new Error(added.reason);
      const cover = await memory.bookCover(added.id);
      return cover.ok ? cover.value.length : -1;
    };
    expect(await coverOf(false)).toBeGreaterThan(0);
    expect(await coverOf(true)).toBe(0);
  });

  it('explains files it can’t add', async () => {
    const memory = platform();
    const drm = await addFile(memory, read, fileOf('drm-locked.epub'));
    expect(drm.kind === 'problem' && drm.reason).toMatch(/locked with DRM, so/);
    const locked = makeMobi({ html: '<p>Locked</p>', encryption: 2 });
    const kindle = await addFile(memory, read, fileOf('novel.azw', locked));
    expect(kindle.kind === 'problem' && kindle.reason).toMatch(/DRM, like most books bought from/);
    const kfx = await addFile(memory, read, fileOf('novel.azw3', new TextEncoder().encode('CONT')));
    expect(kfx.kind === 'problem' && kfx.reason).toMatch(/KFX or Topaz/);
    const scanned = await addFile(memory, read, fileOf('scanned.pdf'));
    expect(scanned.kind === 'problem' && scanned.reason).toMatch(/scanned PDF/);
    const other = await addFile(memory, read, fileOf('notes.docx', new Uint8Array([1, 2, 3])));
    expect(other.kind === 'problem' && other.reason).toMatch(/reads EPUB, MOBI, AZW3, PDF and TXT/);
  });
});

describe('Shelf', () => {
  it('adds books in order, then removes one with Undo', async () => {
    const shelf = new Shelf(platform(), read);
    await shelf.refresh();
    const outcomes = await shelf.add([
      fileOf('alice-gutenberg.txt'),
      fileOf('two-column.pdf'),
      fileOf('drm-locked.epub'),
    ]);
    expect(outcomes.map((outcome) => outcome.kind)).toEqual(['added', 'added', 'problem']);
    expect(shelf.progress).toBeUndefined();
    expect(shelf.books).toHaveLength(2);

    const [first] = shelf.books;
    if (!first) throw new Error('no book');
    await shelf.remove(first);
    expect(shelf.books).toHaveLength(1);
    expect(shelf.removed?.title).toBe(first.title);
    await shelf.undo();
    expect(shelf.books).toHaveLength(2);
    expect(shelf.removed).toBeUndefined();
  });
});

describe('reading a stored book', () => {
  it('pages every chapter and keeps the reader’s place when the page length changes', async () => {
    const memory = platform();
    const added = await addFile(memory, read, fileOf('alice-gutenberg.txt'));
    if (added.kind === 'problem') throw new Error(added.reason);
    const loaded = await memory.loadBook(added.id);
    if (!loaded.ok || !loaded.value) throw new Error('not loaded');
    const reading = { kind: 'book', book: loaded.value } as const;

    const standard = readingPages(reading, 'standard');
    const short = readingPages(reading, 'short');
    expect(short.length).toBeGreaterThan(standard.length);
    expect(standard[0]?.chapter).toMatch(/CHAPTER I/);

    const here = standard[20];
    const there = short[samePlace(short, here) - 1];
    expect(there?.chapterIndex).toBe(here?.chapterIndex);
    expect(there && here && there.start <= here.start).toBe(true);
  });
});
