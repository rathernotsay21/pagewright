import { describe, expect, it, vi } from 'vitest';
import type { Numbers, SessionSnapshot } from '../engine/session';
import type { NewBook } from '../library/types';
import { Shelf } from '../library/shelf.svelte';
import { createMemoryPlatform } from '../platform/memory';
import { CurrentBook } from './current.svelte';

const paragraph = 'The quick brown fox jumps over the lazy dog, then naps in the sun. '.repeat(8);

const book: NewBook = {
  hash: 'book',
  title: 'A Book',
  author: 'Someone',
  language: 'en',
  description: '',
  format: 'txt',
  sourceName: 'book.txt',
  sourcePath: null,
  sourceUrl: null,
  cover: null,
  coverType: null,
  chapters: [
    { title: 'One', skipped: false, text: [paragraph, paragraph, paragraph].join('\n\n') },
    { title: 'Two', skipped: false, text: [paragraph, paragraph].join('\n\n') },
  ],
};

const numbers: Numbers = {
  wpm: 60,
  rawWpm: 62,
  accuracy: 0.97,
  activeMs: 60_000,
  correctChars: 300,
  keystrokes: 310,
  mistakes: 3,
};

const snapshot = (cursor: number): SessionSnapshot => ({
  length: 100,
  cursor,
  floor: 0,
  states: 'c'.repeat(cursor),
  typedAs: [],
  everMissed: [],
  missedWords: [],
  keystrokes: cursor,
  correctKeystrokes: cursor,
  activeMs: 1000,
  keys: [],
  pairs: [],
});

async function setUp() {
  const platform = createMemoryPlatform({ os: 'linux' });
  const added = await platform.addBook(book);
  if (!added.ok) throw new Error('not added');
  const shelf = new Shelf(platform, () => Promise.reject(new Error('no reading here')));
  const problems: string[] = [];
  const reading = new CurrentBook(
    platform,
    () => 'short',
    (problem) => problems.push(problem),
  );
  const loaded = await shelf.load(added.value.id);
  if (!loaded) throw new Error('not loaded');
  reading.open(loaded);
  return { platform, reading, id: added.value.id, problems };
}

describe('CurrentBook', () => {
  it('saves a finished page and picks up from the next one', async () => {
    const { platform, reading, id, problems } = await setUp();
    expect(reading.pages.length).toBeGreaterThan(2);
    expect(reading.continuePage).toBe(1);

    const finished = await reading.finish(1, numbers, 300, {
      keys: [],
      pairs: [],
      missedWords: [],
    });
    expect(finished).toEqual({ chapterFinished: false });
    expect(reading.typed).toHaveLength(1);
    expect(reading.resumePage).toBe(2);
    expect(reading.continuePage).toBe(2);
    expect(reading.fraction).toBeGreaterThan(0);
    const typed = await platform.pagesTyped(id);
    expect(typed.ok && typed.value).toHaveLength(1);
    expect(problems).toEqual([]);
  });

  it('keeps a page typed part-way, and forgets it when the page starts over', async () => {
    const { platform, reading, id } = await setUp();
    const [first] = reading.pages;
    if (!first) throw new Error('no page');
    reading.saveDraft(1, snapshot(10), numbers);
    // A newer draft of the same page, sent while the first waits, replaces it.
    reading.saveDraft(1, snapshot(20), numbers);
    expect(reading.draftOf(first)?.cursor).toBe(20);
    await vi.waitFor(async () => {
      const saved = await platform.drafts(id);
      expect(saved.ok && saved.value.map((draft) => draft.typed)).toEqual([20]);
    });

    reading.showDrafts();
    expect(reading.drafts).toHaveLength(1);
    reading.forgetDraft(first);
    expect(reading.draftOf(first)).toBeUndefined();
    await vi.waitFor(async () => {
      const saved = await platform.drafts(id);
      expect(saved.ok && saved.value).toEqual([]);
    });
  });

  it('starts over from the first page after a reset', async () => {
    const { reading, id } = await setUp();
    await reading.finish(1, numbers, 300, { keys: [], pairs: [], missedWords: [] });
    reading.remember(3);
    expect(reading.resumePage).toBe(3);
    await reading.reset(id);
    expect(reading.typed).toEqual([]);
    expect(reading.resumePage).toBe(1);
    expect(reading.fraction).toBe(0);
  });
});
