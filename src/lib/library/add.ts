import { formatOf, type Book, type Format, type ImportProblem } from '../import/book';
import { fingerprint } from '../import/fingerprint';
import type { Imported } from '../import/importer';
import { chapterText } from '../import/paginate';
import type { BookFile, FileProblem, Platform } from '../platform/types';
import type { NewBook } from './types';

export type AddOutcome =
  | { readonly kind: 'added'; readonly name: string; readonly id: number; readonly title: string }
  | {
      readonly kind: 'existing';
      readonly name: string;
      readonly id: number;
      readonly title: string;
    }
  | {
      readonly kind: 'problem';
      readonly name: string;
      /** Where the file is, so a folder scan can leave it alone next time. */
      readonly path: string | undefined;
      readonly reason: string;
    };

/** What reads a file into a book: the import worker in the app, the importers directly in tests. */
export type Reader = (name: string, bytes: Uint8Array) => Promise<Imported>;

export function toNewBook(book: Book, hash: string, format: Format, file: BookFile): NewBook {
  const title = file.about?.title;
  // A one-chapter book's chapter is named after the book, or after its pages; a better title wins.
  const renamed = (chapterTitle: string) =>
    title !== undefined &&
    book.chapters.length === 1 &&
    (chapterTitle === book.title || /^Pages \d+–\d+$/.test(chapterTitle))
      ? title
      : chapterTitle;
  return {
    hash,
    title: file.about?.title ?? book.title,
    author: file.about?.author ?? book.author,
    language: book.language,
    description: book.description,
    format,
    sourceName: file.name,
    sourcePath: file.path ?? null,
    sourceUrl: file.about?.sourceUrl ?? null,
    cover: (file.about?.plainCover ? undefined : book.cover?.bytes) ?? null,
    coverType: (file.about?.plainCover ? undefined : book.cover?.mediaType) ?? null,
    chapters: book.chapters.map((chapter) => ({
      title: renamed(chapter.title),
      skipped: chapter.skipped,
      text: chapterText(chapter),
    })),
  };
}

const quoted = (name: string) => `“${name}”`;

/** Why a file couldn't be added, in a sentence a reader can act on. */
export function explain(name: string, problem: ImportProblem | FileProblem): string {
  switch (problem.kind) {
    case 'drm':
      return `${quoted(name)} is locked with DRM${formatOf(name) === 'mobi' ? ', like most books bought from Amazon' : ''}, so its text can’t be read. Books without DRM, like those from Standard Ebooks or Project Gutenberg, work.`;
    case 'kindle-only':
      return `${quoted(name)} is in one of Amazon’s own formats (KFX or Topaz), which Pagewright can’t read. The same book as MOBI, AZW3 or EPUB works.`;
    case 'scanned':
      return `${quoted(name)} is a scanned PDF: its pages are pictures of text. Run it through text recognition (OCR) first.`;
    case 'no-text':
      return `${quoted(name)} has no text to type.`;
    case 'unsupported':
    case 'not-a-book':
      return `${quoted(name)} isn’t a book Pagewright can read. It reads EPUB, MOBI, AZW3, PDF and TXT files.`;
    case 'not-an-image':
      return `${quoted(name)} isn’t a picture Pagewright can use. Choose a JPEG, PNG, GIF or WebP image.`;
    case 'damaged':
      return `${quoted(name)} couldn’t be opened. The file may be damaged or incomplete.`;
    case 'missing':
      return `${quoted(name)} isn’t there any more.`;
    case 'denied':
      return `Pagewright isn’t allowed to read ${quoted(name)}.`;
    case 'too-large':
      return `${quoted(name)} is too large to be a book.`;
    case 'failed':
      return `${quoted(name)} couldn’t be read: ${problem.message}`;
  }
}

/** Reads, imports and saves one file. */
export async function addFile(
  platform: Platform,
  read: Reader,
  file: BookFile,
): Promise<AddOutcome> {
  const bytes = await file.read();
  if (!bytes.ok)
    return {
      kind: 'problem',
      name: file.name,
      path: file.path,
      reason: explain(file.name, bytes.error),
    };
  const { hash, result } = await read(file.name, bytes.value);
  if (!result.ok)
    return {
      kind: 'problem',
      name: file.name,
      path: file.path,
      reason: explain(file.name, result.problem),
    };
  const format = formatOf(file.name) ?? 'txt';
  const { title = '', author = '', named = false } = file.about ?? {};
  const identity = named
    ? await fingerprint(new TextEncoder().encode([hash, title, author].join('\n')))
    : hash;
  const saved = await platform.addBook(toNewBook(result.book, identity, format, file));
  if (!saved.ok)
    return {
      kind: 'problem',
      name: file.name,
      path: file.path,
      reason: `${quoted(file.name)} couldn’t be saved: ${saved.error.message}`,
    };
  return {
    kind: saved.value.existing ? 'existing' : 'added',
    name: file.name,
    id: saved.value.id,
    title: file.about?.title ?? result.book.title,
  };
}
