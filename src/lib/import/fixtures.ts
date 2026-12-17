import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Book, ImportResult } from './book';

/** Test-only: reads a file from tests/fixtures/books. */
export function fixture(name: string): Uint8Array {
  return new Uint8Array(
    readFileSync(fileURLToPath(new URL(`../../../tests/fixtures/books/${name}`, import.meta.url))),
  );
}

export function bookOf(result: ImportResult): Book {
  if (!result.ok) throw new Error(`Import failed: ${JSON.stringify(result.problem)}`);
  return result.book;
}

/** A small, readable picture of a book for snapshots: the whole text would drown the diff. */
export function outline(book: Book) {
  return {
    title: book.title,
    author: book.author,
    language: book.language,
    description: book.description.slice(0, 120),
    cover: book.cover
      ? `${book.cover.mediaType}, ${String(book.cover.bytes.length)} bytes`
      : 'none',
    chapters: book.chapters.map((chapter) => ({
      title: chapter.title,
      skipped: chapter.skipped,
      paragraphs: chapter.paragraphs.length,
      characters: chapter.paragraphs.join('\n\n').length,
      first: chapter.paragraphs[0]?.slice(0, 100),
      last: chapter.paragraphs.at(-1)?.slice(-100),
    })),
  };
}
