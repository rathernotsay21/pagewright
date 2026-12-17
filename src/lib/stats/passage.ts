import type { NewChapter } from '../library/types';
import type { Random } from './weak';

/** Enough text that a fast typist (150 wpm, plus a tenth) doesn't run out before time is up. */
export function charactersFor(seconds: number): number {
  // 150 words of 5 characters a minute, and 10% more: 13.75 characters a second.
  return Math.ceil((seconds * 55) / 4);
}

export interface Passage {
  readonly chapter: number;
  readonly paragraphs: string[];
}

/**
 * A run of whole paragraphs from somewhere in the book, long enough for the test. Longer chapters
 * are likelier to be picked, so every part of the book is equally likely. Headings are left out.
 */
export function passageFrom(
  chapters: readonly NewChapter[],
  characters: number,
  random: Random,
): Passage | undefined {
  const usable = chapters
    .map((chapter, index) => ({
      index,
      paragraphs: chapter.text
        .split('\n\n')
        .map((paragraph) => paragraph.trim())
        .filter((paragraph) => paragraph.length > 0 && paragraph !== chapter.title),
      skipped: chapter.skipped,
    }))
    .filter((chapter) => !chapter.skipped && chapter.paragraphs.length > 0);
  const total = usable.reduce((sum, chapter) => sum + chapter.paragraphs.join(' ').length, 0);
  if (total === 0) return undefined;

  let target = random() * total;
  const chosen =
    usable.find((chapter) => {
      target -= chapter.paragraphs.join(' ').length;
      return target < 0;
    }) ?? usable[0];
  if (!chosen) return undefined;

  // Start far enough from the end to fill the test, where the chapter allows.
  const lengths = chosen.paragraphs.map((paragraph) => paragraph.length + 1);
  let latest = chosen.paragraphs.length - 1;
  for (let tail = 0; latest > 0; latest--) {
    tail += lengths[latest] ?? 0;
    if (tail >= characters) break;
  }
  const start = Math.floor(random() * (latest + 1));
  const paragraphs: string[] = [];
  let length = 0;
  for (let i = start; i < chosen.paragraphs.length && length < characters; i++) {
    const paragraph = chosen.paragraphs[i] ?? '';
    paragraphs.push(paragraph);
    length += paragraph.length + 1;
  }
  return { chapter: chosen.index, paragraphs };
}
