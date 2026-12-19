import type { BookFile, Platform } from '../platform/types';

/**
 * The free classics bundled with Pagewright (src-tauri/classics). Each file's title and author are
 * set here because the files spell them for catalogs ("Carroll, Lewis"), not for a shelf.
 */
export interface Starter {
  /** The file in src-tauri/classics. */
  readonly file: string;
  readonly title: string;
  readonly author: string;
  readonly kind: 'book' | 'paper';
  /** Where the text came from: its Project Gutenberg page, or the publisher's copy. */
  readonly sourceUrl: string;
  /**
   * Its cover art in src-tauri/classics, taken from the EPUB by scripts/starter-covers.py. Without
   * one the book gets Pagewright's generated cover, on the shelf and in the library alike.
   */
  readonly cover?: string;
}

const gutenberg = (id: number) => `https://www.gutenberg.org/ebooks/${String(id)}`;

/** A Gutenberg book; `art` is false where its EPUB's cover is only Gutenberg's placeholder. */
const book = (file: string, title: string, author: string, id: number, art = true): Starter => ({
  file: `${file}.epub`,
  title,
  author,
  kind: 'book',
  sourceUrl: gutenberg(id),
  ...(art ? { cover: `${file}-cover.jpg` } : {}),
});

/** The book a first launch puts on the empty shelf, so there's something to open right away. */
export const welcomeBook = book(
  'alice-in-wonderland',
  'Alice’s Adventures in Wonderland',
  'Lewis Carroll',
  11,
);

export const starters: readonly Starter[] = [
  welcomeBook,
  book('peter-pan', 'Peter Pan', 'J. M. Barrie', 16),
  book('a-christmas-carol', 'A Christmas Carol', 'Charles Dickens', 46),
  book('sherlock-holmes', 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 1661),
  book(
    'jekyll-and-hyde',
    'The Strange Case of Dr. Jekyll and Mr. Hyde',
    'Robert Louis Stevenson',
    43,
  ),
  book('call-of-the-wild', 'The Call of the Wild', 'Jack London', 215),
  book('the-great-gatsby', 'The Great Gatsby', 'F. Scott Fitzgerald', 64317),
  book('anne-of-green-gables', 'Anne of Green Gables', 'L. M. Montgomery', 45),
  book('pride-and-prejudice', 'Pride and Prejudice', 'Jane Austen', 1342),
  book('emma', 'Emma', 'Jane Austen', 158),
  book('frankenstein', 'Frankenstein', 'Mary Shelley', 84),
  book('dracula', 'Dracula', 'Bram Stoker', 345),
  book('the-picture-of-dorian-gray', 'The Picture of Dorian Gray', 'Oscar Wilde', 174),
  book('romeo-and-juliet', 'Romeo and Juliet', 'William Shakespeare', 1513),
  book('little-women', 'Little Women', 'Louisa May Alcott', 37106),
  book('tom-sawyer', 'The Adventures of Tom Sawyer', 'Mark Twain', 74),
  book('treasure-island', 'Treasure Island', 'Robert Louis Stevenson', 120),
  book('the-wizard-of-oz', 'The Wonderful Wizard of Oz', 'L. Frank Baum', 55),
  book('the-secret-garden', 'The Secret Garden', 'Frances Hodgson Burnett', 113),
  book('the-time-machine', 'The Time Machine', 'H. G. Wells', 35),
  book('the-war-of-the-worlds', 'The War of the Worlds', 'H. G. Wells', 36),
  book('a-room-with-a-view', 'A Room with a View', 'E. M. Forster', 2641),
  book('the-enchanted-april', 'The Enchanted April', 'Elizabeth von Arnim', 16389),
  book('the-blue-castle', 'The Blue Castle', 'L. M. Montgomery', 67979),
  book('the-yellow-wallpaper', 'The Yellow Wallpaper', 'Charlotte Perkins Gilman', 1952),
  book('the-gift-of-the-magi', 'The Gift of the Magi', 'O. Henry', 7256, false),
  book('grimms-fairy-tales', 'Grimms’ Fairy Tales', 'Jacob and Wilhelm Grimm', 2591),
  book('meditations', 'Meditations', 'Marcus Aurelius', 2680),
  book('the-prince', 'The Prince', 'Niccolò Machiavelli', 1232),
  book('the-art-of-war', 'The Art of War', 'Sun Tzu', 132),
  {
    file: 'bitcoin.pdf',
    title: 'Bitcoin: A Peer-to-Peer Electronic Cash System',
    author: 'Satoshi Nakamoto',
    kind: 'paper',
    sourceUrl: 'https://bitcoin.org/bitcoin.pdf',
  },
  {
    file: 'science-the-endless-frontier.epub',
    title: 'Science, the Endless Frontier',
    author: 'Vannevar Bush',
    kind: 'paper',
    sourceUrl: 'https://nsf-gov-resources.nsf.gov/2023-04/EndlessFrontier75th_w.pdf',
  },
  {
    file: 'darwin-wallace-1858.txt',
    title: 'On the Tendency of Species to Form Varieties',
    author: 'Charles Darwin and Alfred Russel Wallace',
    kind: 'paper',
    sourceUrl: gutenberg(20750),
  },
  {
    file: 'relativity.epub',
    title: 'Relativity: The Special and General Theory',
    author: 'Albert Einstein',
    kind: 'paper',
    sourceUrl: gutenberg(30155),
    cover: 'relativity-cover.jpg',
  },
  {
    file: 'the-federalist-papers.epub',
    title: 'The Federalist Papers',
    author: 'Alexander Hamilton, James Madison and John Jay',
    kind: 'paper',
    sourceUrl: gutenberg(1404),
  },
];

/** Where a book came from, for Book info: the site's name and a note on what was changed. */
/** A starter as a file for the shelf, with its proper title, author and source. */
export function starterFile(starter: Starter, platform: Pick<Platform, 'readStarter'>): BookFile {
  return {
    name: starter.file,
    path: undefined,
    about: {
      title: starter.title,
      author: starter.author,
      sourceUrl: starter.sourceUrl,
      ...(starter.cover ? {} : { plainCover: true }),
    },
    read: () => platform.readStarter(starter.file),
  };
}

export function sourceOf(url: string): { readonly name: string; readonly note: string } {
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  })();
  if (host === 'www.gutenberg.org') {
    const id = /\/ebooks\/(\d+)/.exec(url)?.[1];
    return {
      name: id ? `Project Gutenberg ebook #${id}` : 'Project Gutenberg',
      note: 'Project Gutenberg’s license header and footer are left out of the typing text. The ebook is free to share under the Project Gutenberg License.',
    };
  }
  if (host === 'bitcoin.org')
    return { name: 'bitcoin.org', note: 'Released by its author under the MIT license.' };
  if (host.endsWith('nsf.gov'))
    return {
      name: 'National Science Foundation',
      note: 'A 1945 report to the President, in the public domain. Taken from the NSF’s reprint, without its appendices.',
    };
  return { name: host, note: '' };
}
