/** A book as every importer returns it, before it is saved. Pages are computed from this. */
export interface Book {
  readonly title: string;
  readonly author: string;
  readonly language: string;
  readonly description: string;
  readonly cover: Cover | undefined;
  readonly chapters: readonly Chapter[];
}

export interface Chapter {
  readonly title: string;
  /** In reading order; a "\n" inside one is a line break, as in poetry. */
  readonly paragraphs: readonly string[];
  /** Front and back matter (contents, copyright, index) are skipped unless the reader includes them. */
  readonly skipped: boolean;
}

export interface Cover {
  readonly bytes: Uint8Array;
  readonly mediaType: string;
}

/** `mobi` is every Kindle book Pagewright reads: MOBI and AZW3. */
export type Format = 'epub' | 'mobi' | 'pdf' | 'txt';

/** Why a file couldn't become a book, in terms the interface can explain in plain words. */
export type ImportProblem =
  | { readonly kind: 'drm' }
  /** KFX or Topaz, two formats Amazon keeps to its own apps and devices. */
  | { readonly kind: 'kindle-only' }
  | { readonly kind: 'scanned' }
  | { readonly kind: 'no-text' }
  | { readonly kind: 'unsupported'; readonly extension: string }
  | { readonly kind: 'damaged'; readonly detail: string };

export type ImportResult =
  | { readonly ok: true; readonly book: Book }
  | { readonly ok: false; readonly problem: ImportProblem };

export const imported = (book: Book): ImportResult => ({ ok: true, book });
export const refused = (problem: ImportProblem): ImportResult => ({ ok: false, problem });

/** By a file name's ending. `BOOK_EXTENSIONS` in files.rs lists the same ones. */
const formats: Readonly<Record<string, Format>> = {
  epub: 'epub',
  mobi: 'mobi',
  azw3: 'mobi',
  azw: 'mobi',
  pdf: 'pdf',
  txt: 'txt',
};

/** The endings of the files Pagewright reads. */
export const bookExtensions: readonly string[] = Object.keys(formats);

/** The format a file name claims, if Pagewright reads it. */
export function formatOf(fileName: string): Format | undefined {
  const extension = fileName.toLowerCase().split('.').pop() ?? '';
  return Object.hasOwn(formats, extension) ? formats[extension] : undefined;
}

/** A readable title from a file name: "the_time_machine.txt" → "the time machine". */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  return base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled';
}
