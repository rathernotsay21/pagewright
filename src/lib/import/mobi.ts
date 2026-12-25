import { imageType } from '../library/covers';
import { imported, refused, titleFromFileName, type ImportResult } from './book';
import { splitIntoChapters, type BookFile, type ChapterStart } from './chapters';
import { cleanBook } from './cleanup';
import { findAll, parseXhtml, stripTags, textOf, type Document } from './markup';
import {
  DamagedMobi,
  openMobi,
  type MobiChapter,
  type MobiFile,
  type MobiPart,
  type MobiProblem,
} from './mobi-file';
import { chapterAt, subtitleLike } from './txt';
import { extractText, linksInside, type FileText } from './xhtml';

const lessThan = 0x3c;
const greaterThan = 0x3e;

/** A place inside a tag is moved to the tag's start, and one inside a letter to the letter's. */
function tidyPlace(html: Uint8Array, place: number, encoding: string): number {
  let at = Math.max(0, Math.min(place, html.length));
  if (encoding === 'utf-8') while (at > 0 && ((html[at] ?? 0) & 0xc0) === 0x80) at -= 1;
  if (html[at] === lessThan) return at;
  for (let back = at - 1; back >= 0; back -= 1) {
    if (html[back] === greaterThan) return at;
    if (html[back] === lessThan) return back;
  }
  return at;
}

/** calibre puts spaces around a large first letter in the older format: "<font> T </font>hey were". */
const spacedDropCap = /(<font[^<>]*>) (["'“”‘’«]?\p{L}) (?=<\/font>\p{Ll})/gu;

const markAt = (place: number) => `pagewright-${String(place)}`;

/** A part of the text with an anchor put in at each place a chapter starts. */
function readPart(part: MobiPart, places: readonly number[], encoding: string): Document {
  const decoder = new TextDecoder(encoding);
  const pieces: string[] = [];
  let from = 0;
  const cuts = places
    .map((place) => ({ place, at: tidyPlace(part.html, place - part.start, encoding) }))
    .sort((a, b) => a.at - b.at);
  for (const { place, at } of cuts) {
    pieces.push(decoder.decode(part.html.subarray(from, at)), `<a id="${markAt(place)}"></a>`);
    from = at;
  }
  pieces.push(decoder.decode(part.html.subarray(from)));
  return parseXhtml(pieces.join('').replace(spacedDropCap, '$1$2'));
}

/** The part a place falls in: the last one that starts at or before it. */
const partAt = (parts: readonly MobiPart[], place: number) =>
  parts.reduce((found, part, index) => (part.start <= place ? index : found), 0);

/**
 * A page of contents is little but links to places in the book. The one the book itself names can
 * have more beside them.
 */
function isContents(document: Document, named: boolean): boolean {
  const links = findAll(document, 'a').filter(linksInside);
  if (links.length < (named ? 1 : 3)) return false;
  const linked = links.reduce((sum, link) => sum + textOf(link).length, 0);
  return linked > textOf(document).length * (named ? 0.2 : 0.5);
}

/** The chapters a page of contents links to, for books without an index of them. */
function linkedChapters(
  { parts, encoding, target }: MobiFile,
  contentsPart: number,
): MobiChapter[] {
  const pages = parts.map((part) => readPart(part, [], encoding));
  const named = pages[contentsPart];
  const index =
    named && isContents(named, true)
      ? contentsPart
      : pages.findIndex((page) => isContents(page, false));
  const page = pages[index];
  if (!page) return [];
  const found = new Map<number, string>();
  for (const link of findAll(page, 'a')) {
    const place = target(link.attribs);
    if (place === undefined || partAt(parts, place) === index) continue;
    found.set(place, found.get(place) || textOf(link));
  }
  return [...found].map(([place, title]) => ({ place, title }));
}

const nameLike = (line: string) => subtitleLike(line) && /[\p{L}\p{N}]/u.test(line);

/** Without a list of chapters: headings, "Chapter 4" lines, and short lines that open a page. */
function guessStarts({ paragraphs, headings }: FileText, afterBreak: boolean): ChapterStart[] {
  const starts: ChapterStart[] = [];
  for (let at = 0; at < paragraphs.length; at += 1) {
    const found = chapterAt(paragraphs, at);
    if (found) {
      starts.push({ title: found.title, at });
      at += found.length - 1;
      continue;
    }
    const opening = paragraphs[at] ?? '';
    const heading = headings.find((heading) => heading.at === at)?.text;
    if (heading !== undefined) starts.push({ title: heading, at });
    else if (at === 0 && afterBreak && paragraphs.length > 1 && nameLike(opening))
      starts.push({ title: opening, at });
  }
  return starts;
}

/** Every file of the book, with the places where its chapters start. */
function readFiles(book: MobiFile): BookFile[] {
  const { parts, encoding } = book;
  const contentsPart = book.contentsPage === undefined ? -1 : partAt(parts, book.contentsPage);

  const listed = book.chapters.length > 1 ? book.chapters : linkedChapters(book, contentsPart);
  const chapters = listed.length > 1 ? listed : book.chapters;

  const files = parts.map((part, index): BookFile => {
    const inside = chapters.filter(({ place }) => partAt(parts, place) === index);
    const places = [...new Set(inside.map(({ place }) => place))];
    const document = readPart(part, places, encoding);
    const text = extractText(document, new Set(places.map(markAt)));
    const contents = isContents(document, index === contentsPart);
    if (contents && !inside.length)
      return { text, named: true, starts: [{ title: 'Contents', at: 0 }], matter: true };
    return {
      text,
      named: inside.length > 0,
      starts: inside.map(({ title, place }) => ({ title, at: text.marks.get(markAt(place)) ?? 0 })),
      // With several chapters in it, their titles say which of them is the page of contents.
      matter: contents && inside.length < 2,
    };
  });
  if (chapters.length > 1) return files;

  const guessed = files.map((file, index): BookFile => {
    const starts = file.matter ? [] : guessStarts(file.text, index > 0);
    return { ...file, starts, named: starts.length > 0 };
  });
  const count = guessed.reduce((sum, file) => sum + file.starts.length, 0);
  return count > 1 ? guessed : files;
}

/** Turns a Kindle book (MOBI or AZW3) into a book. */
export function importMobi(bytes: Uint8Array, fileName: string): ImportResult {
  let file: MobiFile | MobiProblem;
  try {
    file = openMobi(bytes);
  } catch (error) {
    if (!(error instanceof DamagedMobi)) throw error;
    return refused({ kind: 'damaged', detail: error.message });
  }
  if (typeof file === 'string') return refused({ kind: file });

  const title = stripTags(file.title) || titleFromFileName(fileName);
  const mediaType = file.cover && imageType(file.cover);
  const book = cleanBook({
    title,
    // calibre calls an author it doesn't know "Unknown", and a missing language "C" or "und".
    author: file.authors
      .map(stripTags)
      .filter((author) => author && author !== 'Unknown')
      .join(' & '),
    language: /^(?!und)[a-z]{2,3}(-|$)/i.test(file.language) ? file.language : '',
    description: stripTags(file.description),
    cover:
      file.cover && mediaType?.startsWith('image/') ? { bytes: file.cover, mediaType } : undefined,
    chapters: splitIntoChapters(readFiles(file), title),
  });
  if (!book.chapters.some((chapter) => !chapter.skipped)) return refused({ kind: 'no-text' });
  return imported(book);
}
