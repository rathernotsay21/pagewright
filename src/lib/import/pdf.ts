import {
  getDocument,
  VerbosityLevel,
  type PDFDocumentProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import { imported, refused, titleFromFileName, type ImportResult } from './book';
import { cleanBook } from './cleanup';
import {
  chaptersOf,
  linesOf,
  looksScanned,
  paragraphsOf,
  removeFurniture,
  vocabulary,
  type OutlineStart,
  type PageText,
  type TextRun,
} from './pdf-layout';

async function readPages(document: PDFDocumentProxy): Promise<PageText[]> {
  const pages: PageText[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const [, , width, height] = page.view;
    const content = await page.getTextContent();
    const runs: TextRun[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const [a = 0, b = 0, , , x = 0, y = 0] = item.transform as number[];
      runs.push({ text: item.str, x, y, width: item.width, size: Math.hypot(a, b) || item.height });
    }
    pages.push({ width: width ?? 612, height: height ?? 792, runs });
    page.cleanup();
  }
  return pages;
}

async function readOutline(document: PDFDocumentProxy): Promise<OutlineStart[]> {
  // pdf.js types promise an array, but a PDF without an outline gives null.
  const outline = (await document.getOutline()) as Awaited<
    ReturnType<PDFDocumentProxy['getOutline']>
  > | null;
  const starts: OutlineStart[] = [];
  for (const entry of outline ?? []) {
    try {
      const destination =
        typeof entry.dest === 'string' ? await document.getDestination(entry.dest) : entry.dest;
      const target: unknown = destination?.[0];
      if (target && typeof target === 'object') {
        starts.push({
          title: entry.title,
          page: await document.getPageIndex(
            target as Parameters<PDFDocumentProxy['getPageIndex']>[0],
          ),
        });
      } else if (typeof target === 'number') {
        starts.push({ title: entry.title, page: target });
      }
    } catch {
      // An outline entry pointing nowhere: leave it out rather than fail the whole book.
    }
  }
  return starts;
}

export async function importPdf(bytes: Uint8Array, fileName: string): Promise<ImportResult> {
  const task = getDocument({
    data: bytes,
    verbosity: VerbosityLevel.ERRORS,
    disableFontFace: true,
    useSystemFonts: false,
  });
  let document: PDFDocumentProxy;
  try {
    document = await task.promise;
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return refused({
      kind: name === 'PasswordException' ? 'drm' : 'damaged',
      detail: name || 'unreadable',
    });
  }
  try {
    const pages = await readPages(document);
    if (looksScanned(pages)) return refused({ kind: 'scanned' });
    const lines = removeFurniture(
      pages.map((page, index) => linesOf(page, index)),
      pages.map((page) => page.height),
    ).flat();
    const paragraphs = paragraphsOf(lines, vocabulary(lines));
    const info = (await document.getMetadata()).info as Record<string, unknown>;
    // Tools fill blanks with placeholders like "untitled", "anonymous" or "Microsoft Word - draft.docx".
    const field = (name: string) => {
      const value = typeof info[name] === 'string' ? info[name].trim() : '';
      return /^(untitled|unknown|anonymous|unspecified|none|microsoft word\b.*)$/i.test(value)
        ? ''
        : value;
    };
    const book = cleanBook({
      title: field('Title') || titleFromFileName(fileName),
      author: field('Author'),
      language: field('Language'),
      description: field('Subject'),
      cover: undefined,
      chapters: chaptersOf(paragraphs, await readOutline(document), pages.length),
    });
    return book.chapters.some((chapter) => !chapter.skipped)
      ? imported(book)
      : refused({ kind: 'no-text' });
  } finally {
    await task.destroy();
  }
}
