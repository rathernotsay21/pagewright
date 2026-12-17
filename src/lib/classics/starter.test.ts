import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readBook } from '../import/read-book';
import { starters } from './starter';

const folder = new URL('../../../src-tauri/classics/', import.meta.url);

describe('starter shelf', () => {
  it('lists every bundled file once, and only bundled files', () => {
    const files = readdirSync(folder).sort();
    const listed = starters.flatMap((starter) =>
      starter.cover ? [starter.file, starter.cover] : [starter.file],
    );
    expect(listed.sort()).toEqual(files);
    expect(starters.filter((starter) => starter.kind === 'book')).toHaveLength(30);
  });

  it('names files so the app will open them', () => {
    for (const { file, cover } of starters) {
      expect(file).toMatch(/^[a-z0-9-]+\.(epub|txt|pdf)$/);
      if (cover) expect(cover).toMatch(/^[a-z0-9-]+-cover\.jpg$/);
    }
  });

  it('gives every book but one placeholder its cover art', () => {
    const plain = starters.filter((starter) => starter.kind === 'book' && !starter.cover);
    expect(plain.map((starter) => starter.file)).toEqual(['the-gift-of-the-magi.epub']);
    for (const { cover } of starters) {
      if (!cover) continue;
      const bytes = readFileSync(new URL(cover, folder));
      expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
      expect(bytes.length).toBeLessThan(150_000);
    }
  });

  describe.each(starters.map((starter) => [starter.file, starter] as const))('%s', (_, starter) => {
    it(
      'imports with its text first and Project Gutenberg left out',
      { timeout: 60_000 },
      async () => {
        const result = await readBook(
          new Uint8Array(readFileSync(new URL(starter.file, folder))),
          starter.file,
        );
        if (!result.ok) throw new Error(`refused: ${result.problem.kind}`);
        const typed = result.book.chapters.filter((chapter) => !chapter.skipped);
        expect(typed.length).toBeGreaterThan(0);
        const text = typed.map((chapter) => chapter.paragraphs.join('\n')).join('\n');
        expect(text.length).toBeGreaterThan(5_000);
        expect(text).not.toMatch(/project gutenberg/i);
        expect(text).not.toMatch(/gutenberg\.org/i);
      },
    );
  });
});
