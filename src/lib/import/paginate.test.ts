import { describe, expect, it } from 'vitest';
import type { Chapter } from './book';
import { bookOf, fixture } from './fixtures';
import {
  chapterText,
  pageParagraphs,
  paginate,
  paginateText,
  pageTargets,
  type PageLength,
} from './paginate';
import { importTxt } from './txt';

const alice = bookOf(importTxt(fixture('alice-gutenberg.txt'), 'alice.txt'));

describe('paginateText', () => {
  it('keeps a short text on one page', () => {
    expect(paginateText('Short text.', 1400)).toEqual([{ start: 0, end: 11 }]);
  });

  it('prefers a paragraph break near the target', () => {
    const one = 'a'.repeat(9) + ' ' + 'b'.repeat(80);
    const text = `${one}\n\n${'c '.repeat(60)}end.`;
    const [first] = paginateText(text, 100);
    expect(text.slice(first?.start, first?.end)).toBe(one);
  });

  it('falls back to the end of a sentence, then to a space', () => {
    const sentences = 'This is one sentence. '.repeat(20).trim();
    for (const page of paginateText(sentences, 100)) {
      expect(sentences.slice(page.start, page.end)).toMatch(/\.$/);
    }
    const words = 'word '.repeat(100).trim();
    for (const page of paginateText(words, 100)) {
      expect(words.slice(page.start, page.end)).toMatch(/^word( word)*$/);
    }
  });

  it('never splits an over-long word', () => {
    const text = `start ${'x'.repeat(500)} end`;
    const pages = paginateText(text, 100).map((page) => text.slice(page.start, page.end));
    expect(pages.join(' ')).toBe(text);
    expect(pages.some((page) => page.includes('x'.repeat(500)))).toBe(true);
  });
});

describe('paginate a real book', () => {
  it.each(['short', 'standard', 'long'] as PageLength[])(
    '%s pages stay near the target and keep every word',
    (length) => {
      const target = pageTargets[length];
      const pages = paginate(alice.chapters, length);
      const byChapter = new Map<number, typeof pages>();
      for (const page of pages)
        byChapter.set(page.chapter, [...(byChapter.get(page.chapter) ?? []), page]);
      for (const [index, chapterPages] of byChapter) {
        const chapter = alice.chapters[index] as Chapter;
        const text = chapterText(chapter);
        // Rejoining the pages gives back the chapter: nothing lost, no word split, no chapter crossed.
        const words = chapterPages.flatMap((page) => text.slice(page.start, page.end).split(/\s+/));
        expect(words).toEqual(text.split(/\s+/));
        chapterPages.slice(0, -1).forEach((page) => {
          expect(page.end - page.start).toBeGreaterThanOrEqual(target * 0.7);
          expect(page.end - page.start).toBeLessThanOrEqual(target * 1.3);
          expect(text.charAt(page.end)).toMatch(/\s/);
        });
        expect(chapterPages.at(-1)?.end).toBe(text.length);
      }
    },
  );

  it('leaves skipped chapters out and depends only on the text', () => {
    const pages = paginate(alice.chapters, 'standard');
    expect(pages.every((page) => !alice.chapters[page.chapter]?.skipped)).toBe(true);
    expect(paginate(alice.chapters, 'standard')).toEqual(pages);
  });

  it('turns a page back into paragraphs', () => {
    const [page] = paginate(alice.chapters, 'standard');
    const chapter = alice.chapters[page?.chapter ?? 0] as Chapter;
    const paragraphs = pageParagraphs(
      chapterText(chapter),
      page ?? { chapter: 0, start: 0, end: 0 },
    );
    expect(paragraphs[0]).toMatch(/^CHAPTER I\./);
    expect(paragraphs[1]).toMatch(/^Alice was beginning/);
    expect(chapter.paragraphs).toEqual(expect.arrayContaining(paragraphs.slice(0, -1)));
  });
});
