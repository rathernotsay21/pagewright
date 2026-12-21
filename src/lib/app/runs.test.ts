import { describe, expect, it } from 'vitest';
import { createMemoryPlatform } from '../platform/memory';
import { randomPassage, testRun, wordRun } from './runs';
import type { View } from './view';

describe('randomPassage', () => {
  it('uses the sample when the shelf has no books', async () => {
    const passage = await randomPassage(createMemoryPlatform({ os: 'linux' }), [], 500);
    expect(passage.bookId).toBeNull();
    expect(passage.paragraphs.join(' ').length).toBeGreaterThanOrEqual(500);
  });
});

describe('testRun', () => {
  it('goes back to the typing test', () => {
    const run = testRun(60, { bookId: 3, title: 'A Book', chapter: 'One', paragraphs: ['Hi.'] });
    expect(run).toMatchObject({ kind: 'test', seconds: 60, bookId: 3, back: { kind: 'sections' } });
    expect(run.backLabel).toBe('Back to typing test');
  });
});

describe('wordRun', () => {
  const typing = (page: number, sample = false): View => ({
    kind: 'typing',
    page,
    attempt: 2,
    sample,
  });

  it('goes on to the next page of the book after a word from a page', () => {
    const run = wordRun('quick', typing(4), 10, true);
    expect(run.back).toEqual({ kind: 'typing', page: 5, attempt: 0, sample: false });
    expect(run.backLabel).toBe('On to the next page');
    expect(run.title).toBe('Practice “quick”');
  });

  it('goes back to the book after its last page, and to the library after the sample', () => {
    expect(wordRun('quick', typing(10), 10, true).back).toEqual({ kind: 'book' });
    expect(wordRun('quick', typing(2, true), 10, false).backLabel).toBe('Back to library');
  });

  it('goes back where a drill was going, or to stats', () => {
    const first = wordRun('quick', typing(4), 10, true);
    const second = wordRun('brown', { kind: 'run', run: first, attempt: 0 }, 10, true);
    expect(second.back).toEqual(first.back);
    expect(wordRun('quick', { kind: 'sections' }, 0, false).backLabel).toBe('Back to stats');
  });
});
