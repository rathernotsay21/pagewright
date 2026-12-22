import { chapterText, paginate, type PageLength } from '../import/paginate';
import type { Chapter } from '../import/book';
import type { BookFile } from '../platform/types';
import type { Reader } from './add';

/** What the importer makes of the text so far. */
interface Read {
  /** The text's own title and author when it has them; else its first words, and no author. */
  readonly title: string;
  readonly author: string;
  readonly chapters: readonly Chapter[];
  readonly words: number;
}

/** Longest title made from the text's first words. */
const longestTitle = 36;

/** A title for text that was given none: its first line, or as many of its words as fit a cover. */
export function firstWords(text: string): string {
  const line = text.trimStart().split(/[\r\n]/, 1)[0] ?? '';
  const words = line.replace(/\s+/g, ' ').trim();
  if (words.length <= longestTitle) return words.replace(/[\s.,;:]+$/, '');
  const cut = words.slice(0, longestTitle + 1);
  const end = cut.lastIndexOf(' ');
  return `${cut.slice(0, end > 0 ? end : longestTitle).replace(/[\s.,;:–—-]+$/, '')}…`;
}

/** The text a paste brings, or undefined when it's something else: a picture, or copied files. */
export function pastedText(clipboard: DataTransfer | null): string | undefined {
  if (!clipboard || clipboard.types.includes('Files')) return undefined;
  if (clipboard.getData('text/uri-list').startsWith('file:')) return undefined;
  const text = clipboard.getData('text/plain');
  return text.trim() ? text : undefined;
}

/**
 * The text in the paste window. It outlives the window, so Esc loses nothing: the text is there
 * when the window opens again, until it's added, cancelled or replaced by another paste.
 */
export class PastedText {
  title = $state('');
  author = $state('');
  text = $state('');
  read: Read | undefined = $state.raw();

  readonly #reader: Reader;

  constructor(reader: Reader) {
    this.#reader = reader;
  }

  start(text = '') {
    this.title = '';
    this.author = '';
    this.text = text;
    this.read = undefined;
  }

  /** Reads the text as the import will, to count its pages and find its title. */
  async measure(): Promise<void> {
    const { text } = this;
    const { result } = await this.#reader(this.#name(), new TextEncoder().encode(text));
    // Typed on or replaced meanwhile: a newer reading is on its way.
    if (text !== this.text) return;
    if (!result.ok) {
      this.read = undefined;
      return;
    }
    const { title, author, chapters } = result.book;
    const typed = chapters.filter((chapter) => !chapter.skipped);
    this.read = {
      title,
      author,
      chapters,
      words: typed.reduce((sum, c) => sum + (chapterText(c).match(/\S+/g)?.length ?? 0), 0),
    };
  }

  pages(length: PageLength): number {
    return this.read ? paginate(this.read.chapters, length).length : 0;
  }

  /** The text as a file for the shelf to add, like any other TXT book. */
  file(): BookFile {
    const bytes = new TextEncoder().encode(this.text);
    const title = this.title.trim();
    const author = this.author.trim();
    return {
      name: this.#name(),
      path: undefined,
      about: { ...(title && { title }), ...(author && { author }), named: !!(title || author) },
      read: () => Promise.resolve({ ok: true, value: bytes }),
    };
  }

  /** The importer takes a title from the file's name when the text has none of its own. */
  #name(): string {
    return `${this.title.trim() || firstWords(this.text)}.txt`;
  }
}
