import type { BookSummary } from '../library/types';
import type { Platform } from '../platform/types';
import { samplePages } from '../sample';
import { passageFrom } from '../stats/passage';
import type { WeakSpots } from '../stats/types';
import { oneWordDrill, slowestPairs, weakWordsDrill, wordsIn, type Random } from '../stats/weak';
import type { Run, View } from './view';

/** Text for a test or drill, and the book it came from. */
export interface Passage {
  readonly bookId: number | null;
  readonly title: string;
  readonly chapter: string;
  readonly paragraphs: readonly string[];
}

/** A passage from a random book on the shelf, or the sample when there are none. */
export async function randomPassage(
  platform: Pick<Platform, 'loadBook'>,
  books: readonly BookSummary[],
  characters: number,
  random: Random = Math.random,
): Promise<Passage> {
  const candidates = books.filter((book) => book.characters > 0);
  for (let tries = 0; tries < 3 && candidates.length > 0; tries++) {
    const book = candidates[Math.floor(random() * candidates.length)];
    if (!book) break;
    const loaded = await platform.loadBook(book.id);
    if (!loaded.ok || !loaded.value) continue;
    const passage = passageFrom(loaded.value.chapters, characters, random);
    if (passage) {
      return {
        bookId: book.id,
        title: book.title,
        chapter: loaded.value.chapters[passage.chapter]?.title ?? '',
        paragraphs: passage.paragraphs,
      };
    }
  }
  const sample = samplePages.flatMap((page) => page.paragraphs).slice(1);
  const paragraphs: string[] = [];
  while (paragraphs.join(' ').length < characters) paragraphs.push(...sample);
  return {
    bookId: null,
    title: samplePages[0]?.book ?? 'Sample',
    chapter: '',
    paragraphs,
  };
}

/** A timed test on a passage; back goes to the Typing test section. */
export function testRun(seconds: number, passage: Passage): Run {
  return {
    kind: 'test',
    seconds,
    ...passage,
    back: { kind: 'sections' },
    backLabel: 'Back to typing test',
  };
}

/**
 * A minute of the words missed most, mixed with words from `passage` that hold the slowest
 * pairs. Undefined until there are missed words to build it from.
 */
export function weakWordsRun(weak: WeakSpots, passage: Passage, random: Random): Run | undefined {
  const lines = weakWordsDrill(
    weak.words,
    slowestPairs(weak),
    wordsIn(passage.paragraphs.join(' ')),
    random,
  );
  if (lines.length === 0) return undefined;
  return {
    kind: 'drill',
    seconds: 60,
    bookId: null,
    title: 'Weak words',
    chapter: '',
    paragraphs: lines,
    back: { kind: 'sections' },
    backLabel: 'Back to stats',
  };
}

/**
 * A short drill of one missed word, started from `from`. Afterwards it goes on to where the
 * reader was going: the next page of the book (`pages` long), the book, or back to stats.
 */
export function wordRun(word: string, from: View, pages: number, hasBook: boolean): Run {
  let back: View = from;
  let backLabel = 'Back to stats';
  if (from.kind === 'typing') {
    const nextPage = from.page < pages ? from.page + 1 : undefined;
    back =
      from.sample || !hasBook
        ? { kind: 'sections' }
        : nextPage !== undefined
          ? { kind: 'typing', page: nextPage, attempt: 0, sample: false }
          : { kind: 'book' };
    backLabel =
      back.kind === 'typing'
        ? 'On to the next page'
        : back.kind === 'book'
          ? 'Back to book'
          : 'Back to library';
  } else if (from.kind === 'run') {
    back = from.run.back;
    backLabel = from.run.backLabel;
  }
  return {
    kind: 'drill',
    seconds: 0,
    bookId: null,
    title: `Practice “${word}”`,
    chapter: '',
    paragraphs: oneWordDrill(word),
    back,
    backLabel,
  };
}
