import type { Chapter } from './book';
import { looksLikeMatter } from './cleanup';
import type { FileText } from './xhtml';

/** Where the table of contents says a chapter starts in a file. */
export interface ChapterStart {
  readonly title: string;
  /** The index of its first paragraph. */
  readonly at: number;
}

/** One file of an ebook, or one part of a MOBI's text, in reading order. */
export interface BookFile {
  readonly text: FileText;
  /** Whether the table of contents names this file, even if a chapter's place in it wasn't found. */
  readonly named: boolean;
  readonly starts: readonly ChapterStart[];
  /** A cover, contents or copyright page. */
  readonly matter: boolean;
}

/**
 * Text before a file's first chapter this long is the end of the chapter before it: Project
 * Gutenberg's larger books are cut into files by size. Anything shorter is the next chapter's own,
 * such as "PART TWO" on a line above it.
 */
const runOver = 80;

/** Splits a book's files into chapters where its table of contents says they start. */
export function splitIntoChapters(files: readonly BookFile[], bookTitle: string): Chapter[] {
  const plain = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  // A table-of-contents entry named after the book itself points at the title page.
  const isMatter = (title: string) => looksLikeMatter(title) || plain(title) === plain(bookTitle);
  const chapters: { title: string; paragraphs: string[]; skipped: boolean; matter: boolean }[] = [];

  for (const { text: file, named, matter, starts: unordered } of files) {
    const starts = [...unordered].sort((a, b) => a.at - b.at);
    const firstStart = starts[0]?.at ?? file.paragraphs.length;
    const lead = file.paragraphs.slice(0, firstStart);
    const previous = chapters.at(-1);
    if (lead.length) {
      const continues =
        !named ||
        (previous?.skipped === false &&
          lead.join('').length >= runOver &&
          !file.headings.some((h) => h.at < firstStart));
      if (previous && continues && !matter) {
        // A long chapter split across files: the rest of it has no entry of its own.
        previous.paragraphs.push(...lead);
      } else {
        const heading = file.headings.find((h) => h.at <= firstStart)?.text;
        const title =
          heading ?? (previous ? `Section ${String(chapters.length + 1)}` : 'Front matter');
        chapters.push({
          title,
          paragraphs: lead,
          skipped: matter || !previous || isMatter(title),
          matter: matter || looksLikeMatter(title),
        });
      }
    }
    starts.forEach((start, index) => {
      const end = starts[index + 1]?.at ?? file.paragraphs.length;
      const title =
        start.title ||
        file.headings.find((h) => h.at >= start.at && h.at <= end)?.text ||
        `Section ${String(chapters.length + 1)}`;
      chapters.push({
        title,
        paragraphs: file.paragraphs.slice(start.at, end),
        skipped: matter || isMatter(title),
        matter: matter || looksLikeMatter(title),
      });
    });
  }
  // A short work can be one entry named after the book (The Yellow Wallpaper): when that leaves
  // nothing to type, the entry is the text, not a title page.
  const typed = chapters.some((chapter) => !chapter.skipped && chapter.paragraphs.length > 0);
  return chapters.map(({ title, paragraphs, skipped, matter }) => ({
    title,
    paragraphs,
    skipped: typed ? skipped : matter,
  }));
}
