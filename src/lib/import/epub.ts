import { unzipSync } from 'fflate';
import {
  imported,
  refused,
  titleFromFileName,
  type Chapter,
  type Cover,
  type ImportResult,
} from './book';
import { cleanBook, looksLikeMatter } from './cleanup';
import {
  attribute,
  elements,
  findAll,
  findFirst,
  localName,
  parseXhtml,
  parseXml,
  stripTags,
  textOf,
  type Element,
} from './markup';
import { decodeText } from './text';
import { extractText } from './xhtml';

interface ManifestItem {
  readonly id: string;
  readonly path: string;
  readonly mediaType: string;
  readonly properties: string;
}

interface TocEntry {
  readonly path: string;
  readonly fragment: string | undefined;
  readonly title: string;
}

/** Undoes percent-encoding. With a stray "%" there is none to undo, so the text stays as written. */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Resolves an href inside the archive against the file that holds it. */
export function resolvePath(base: string, href: string): string {
  const path = decoded(href.split('#')[0] ?? '');
  const folder = base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : '';
  const parts: string[] = [];
  for (const part of (path.startsWith('/') ? path.slice(1) : folder + path).split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

const fragmentOf = (href: string) => {
  const index = href.indexOf('#');
  return index < 0 || index === href.length - 1 ? undefined : decoded(href.slice(index + 1));
};

// Font obfuscation (IDPF and Adobe) also lives in encryption.xml but isn't DRM.
const fontObfuscation = new Set([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
]);

function hasDrm(files: Map<string, Uint8Array>): boolean {
  // Apple's FairPlay leaves sinf.xml; Adobe and others list encrypted files in encryption.xml.
  if (files.has('META-INF/sinf.xml')) return true;
  const encryption = files.get('META-INF/encryption.xml');
  if (!encryption) return false;
  return findAll(parseXml(decodeText(encryption)), 'encrypteddata').some((entry) => {
    const method = findFirst(entry, 'encryptionmethod');
    return !fontObfuscation.has(method ? (attribute(method, 'Algorithm') ?? '') : '');
  });
}

function readManifest(opf: Element[], opfPath: string): Map<string, ManifestItem> {
  const items = new Map<string, ManifestItem>();
  for (const item of opf) {
    const id = item.attribs['id'];
    const href = item.attribs['href'];
    if (!id || !href) continue;
    items.set(id, {
      id,
      path: resolvePath(opfPath, href),
      mediaType: item.attribs['media-type'] ?? '',
      properties: item.attribs['properties'] ?? '',
    });
  }
  return items;
}

/** The EPUB 3 nav document's table of contents, flattened in reading order. */
function navEntries(text: string, path: string): TocEntry[] {
  const document = parseXhtml(text);
  const navs = findAll(document, 'nav');
  const toc =
    navs.find((nav) => /\btoc\b/.test(nav.attribs['epub:type'] ?? nav.attribs['role'] ?? '')) ??
    navs[0];
  if (!toc) return [];
  return findAll(toc, 'a')
    .filter((link) => link.attribs['href'])
    .map((link) => ({
      path: resolvePath(path, link.attribs['href'] ?? ''),
      fragment: fragmentOf(link.attribs['href'] ?? ''),
      title: textOf(link),
    }));
}

/** The EPUB 2 NCX's navMap, flattened in reading order. */
function ncxEntries(text: string, path: string): TocEntry[] {
  return findAll(parseXml(text), 'navpoint').flatMap((point) => {
    const content = elements(point.children).find((child) => localName(child) === 'content');
    const label = elements(point.children).find((child) => localName(child) === 'navlabel');
    const src = content?.attribs['src'];
    if (!src) return [];
    return [
      {
        path: resolvePath(path, src),
        fragment: fragmentOf(src),
        title: label ? textOf(label) : '',
      },
    ];
  });
}

/**
 * Text before a file's first chapter this long is the end of the chapter before it: Project
 * Gutenberg's larger books are cut into files by size. Anything shorter is the next chapter's own,
 * such as "PART TWO" on a line above it.
 */
const runOver = 80;

const matterKinds =
  /\b(cover|titlepage|halftitlepage|toc|copyright-page|colophon|index|imprint|landmarks|loi|lot|seriespage)\b/;

export function importEpub(bytes: Uint8Array, fileName: string): ImportResult {
  let files: Map<string, Uint8Array>;
  try {
    files = new Map(Object.entries(unzipSync(bytes)));
  } catch {
    return refused({ kind: 'damaged', detail: 'not-zip' });
  }
  if (hasDrm(files)) return refused({ kind: 'drm' });

  const read = (path: string) => {
    const file = files.get(path);
    return file ? decodeText(file) : undefined;
  };

  const container = read('META-INF/container.xml');
  const rootfile = container ? findFirst(parseXml(container), 'rootfile') : undefined;
  const opfPath = rootfile?.attribs['full-path'];
  const opfText = opfPath ? read(opfPath) : undefined;
  if (!opfPath || !opfText) return refused({ kind: 'damaged', detail: 'no-package' });

  const opf = parseXml(opfText);
  const metadata = findFirst(opf, 'metadata');
  const meta = (name: string) =>
    metadata ? findAll(metadata, name).map(textOf).filter(Boolean) : [];
  const manifest = readManifest(findAll(opf, 'item'), opfPath);
  const spine = findFirst(opf, 'spine');
  const order = (spine ? findAll(spine, 'itemref') : [])
    .filter((ref) => ref.attribs['linear'] !== 'no')
    .flatMap((ref) => {
      const item = manifest.get(ref.attribs['idref'] ?? '');
      return item && /x?html|xml/.test(item.mediaType) ? [item] : [];
    });

  const nav = [...manifest.values()].find((item) => /\bnav\b/.test(item.properties));
  const ncx =
    manifest.get(spine?.attribs['toc'] ?? '') ??
    [...manifest.values()].find((item) => item.mediaType === 'application/x-dtbncx+xml');
  const navText = nav ? read(nav.path) : undefined;
  const ncxText = ncx ? read(ncx.path) : undefined;
  let toc = navText && nav ? navEntries(navText, nav.path) : [];
  if (!toc.length && ncxText && ncx) toc = ncxEntries(ncxText, ncx.path);

  const title = meta('title')[0] ?? titleFromFileName(fileName);
  const chapters = readChapters(order, toc, read, nav?.path, title);
  const book = cleanBook({
    title,
    author: meta('creator').join(' & '),
    language: meta('language')[0] ?? '',
    description: stripTags(meta('description')[0] ?? ''),
    cover: readCover(manifest, metadata, files),
    chapters,
  });
  if (!book.chapters.some((chapter) => !chapter.skipped)) return refused({ kind: 'no-text' });
  return imported(book);
}

function readChapters(
  order: readonly ManifestItem[],
  toc: readonly TocEntry[],
  read: (path: string) => string | undefined,
  navPath: string | undefined,
  bookTitle: string,
): Chapter[] {
  const plain = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  // A table-of-contents entry named after the book itself points at the title page.
  const isMatter = (title: string) => looksLikeMatter(title) || plain(title) === plain(bookTitle);
  const chapters: { title: string; paragraphs: string[]; skipped: boolean; matter: boolean }[] = [];
  const titled = new Set(toc.map((entry) => entry.path));

  for (const item of order) {
    const text = read(item.path);
    if (text === undefined) continue;
    const entries = toc.filter((entry) => entry.path === item.path);
    const anchors = new Set(entries.flatMap((entry) => (entry.fragment ? [entry.fragment] : [])));
    const file = extractText(parseXhtml(text), anchors);
    const matter = item.path === navPath || matterKinds.test(file.kind);

    // Where each chapter in this file starts; the file's own start if an entry names no fragment.
    const starts = entries
      .map((entry) => ({ entry, at: entry.fragment ? file.marks.get(entry.fragment) : 0 }))
      .filter((start): start is { entry: TocEntry; at: number } => start.at !== undefined)
      .sort((a, b) => a.at - b.at);

    const firstStart = starts[0]?.at ?? file.paragraphs.length;
    const lead = file.paragraphs.slice(0, firstStart);
    const previous = chapters.at(-1);
    if (lead.length) {
      const continues =
        !titled.has(item.path) ||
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
    starts.forEach(({ entry, at }, index) => {
      const end = starts[index + 1]?.at ?? file.paragraphs.length;
      const title =
        entry.title ||
        file.headings.find((h) => h.at >= at && h.at <= end)?.text ||
        `Section ${String(chapters.length + 1)}`;
      chapters.push({
        title,
        paragraphs: file.paragraphs.slice(at, end),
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

function readCover(
  manifest: Map<string, ManifestItem>,
  metadata: Element | undefined,
  files: Map<string, Uint8Array>,
): Cover | undefined {
  const items = [...manifest.values()];
  const named = metadata
    ? findAll(metadata, 'meta').find((meta) => meta.attribs['name'] === 'cover')?.attribs['content']
    : undefined;
  const image =
    items.find((item) => /\bcover-image\b/.test(item.properties)) ??
    (named ? manifest.get(named) : undefined) ??
    items.find((item) => item.mediaType.startsWith('image/') && /cover/i.test(item.id + item.path));
  const bytes = image?.mediaType.startsWith('image/') ? files.get(image.path) : undefined;
  return image && bytes ? { bytes, mediaType: image.mediaType } : undefined;
}
