import { looksLikeMatter } from './cleanup';
import type { Chapter } from './book';

/** One positioned piece of text from a PDF page (pdf.js text item). */
export interface TextRun {
  readonly text: string;
  readonly x: number;
  /** Baseline, measured up from the bottom of the page. */
  readonly y: number;
  readonly width: number;
  /** Font size in points. */
  readonly size: number;
}

export interface PageText {
  readonly width: number;
  readonly height: number;
  readonly runs: readonly TextRun[];
}

export interface Line {
  text: string;
  readonly x: number;
  right: number;
  readonly y: number;
  readonly size: number;
  readonly page: number;
  column: number;
}

interface Paragraph {
  readonly text: string;
  readonly page: number;
  readonly heading: boolean;
}

/** Joins runs that share a baseline, in the order the page draws them. */
export function linesOf(page: PageText, index: number): Line[] {
  const lines: Line[] = [];
  for (const run of page.runs) {
    if (!run.text.trim()) continue;
    const last = lines.at(-1);
    const gap = last ? run.x - last.right : 0;
    // Same baseline and close by; a wide gap on one baseline is the gutter between columns.
    if (
      last &&
      Math.abs(last.y - run.y) <= run.size * 0.4 &&
      gap >= -run.size &&
      gap < run.size * 2.5
    ) {
      const spaced = /\s$/.test(last.text) || /^\s/.test(run.text);
      last.text += (gap > run.size * 0.15 && !spaced ? ' ' : '') + run.text;
      last.right = run.x + run.width;
    } else {
      lines.push({
        text: run.text,
        x: run.x,
        right: run.x + run.width,
        y: run.y,
        size: run.size,
        page: index,
        column: 0,
      });
    }
  }
  for (const line of lines) line.text = line.text.replace(/\s+/g, ' ').trim();
  return orderColumns(lines, page.width);
}

/**
 * Two-column pages read down the left column, then down the right. A line that starts in the
 * left half but runs past the middle (a title, a long heading) is read with the left column.
 */
export function orderColumns(lines: Line[], width: number): Line[] {
  const middle = width / 2;
  const left = lines.filter((line) => line.x < middle - 4);
  const right = lines.filter((line) => line.x >= middle - 4);
  const narrowLeft = left.filter((line) => line.right <= middle + 4);
  if (narrowLeft.length < 5 || right.length < 5) return lines;
  for (const line of right) line.column = 1;
  const byHeight = (a: Line, b: Line) => b.y - a.y;
  return [...left.sort(byHeight), ...right.sort(byHeight)];
}

const pageNumber = /^(\d{1,4}|[ivxlcdm]{1,7}|page \d+( of \d+)?|- ?\d+ ?-)$/i;

/** Drops running headers, footers and page numbers: short lines repeated at the same height. */
export function removeFurniture(pages: readonly Line[][], heights: readonly number[]): Line[][] {
  const margin = (page: number, line: Line) => {
    const height = heights[page] ?? 792;
    return line.y > height * 0.9 || line.y < height * 0.1;
  };
  const keyOf = (line: Line) =>
    `${String(Math.round(line.y / 6))}|${line.text.replace(/\d+/g, '#').toLowerCase()}`;
  const counts = new Map<string, number>();
  pages.forEach((lines, page) => {
    for (const key of new Set(lines.filter((line) => margin(page, line)).map(keyOf))) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });
  const repeated = Math.max(3, Math.ceil(pages.length * 0.3));
  return pages.map((lines, page) =>
    lines.filter(
      (line) =>
        !margin(page, line) ||
        !(
          pageNumber.test(line.text) ||
          (line.text.length < 80 && (counts.get(keyOf(line)) ?? 0) >= repeated)
        ),
    ),
  );
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

const percentile = (values: readonly number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * p)] ?? 0;
};

/** Every word in the book, so a word hyphenated across lines can be rejoined only when it exists. */
export function vocabulary(lines: readonly Line[]): Set<string> {
  const words = new Set<string>();
  for (const line of lines) {
    for (const word of line.text.toLowerCase().match(/\p{L}+/gu) ?? []) words.add(word);
  }
  return words;
}

function join(previous: string, next: string, words: ReadonlySet<string>): string {
  const hyphenated = /(\p{L}+)-$/u.exec(previous);
  const rest = /^(\p{Ll}+)/u.exec(next);
  if (hyphenated && rest) {
    const whole = (hyphenated[1] ?? '') + (rest[1] ?? '');
    return words.has(whole.toLowerCase()) ? previous.slice(0, -1) + next : previous + next;
  }
  return `${previous} ${next}`;
}

/** Rebuilds paragraphs from line gaps, indentation and short last lines; larger type is a heading. */
export function paragraphsOf(lines: readonly Line[], words: ReadonlySet<string>): Paragraph[] {
  if (!lines.length) return [];
  const bodySize = median(lines.map((line) => line.size));
  const gaps: number[] = [];
  lines.forEach((line, index) => {
    const before = lines[index - 1];
    if (before && before.page === line.page && before.column === line.column && before.y > line.y) {
      gaps.push(before.y - line.y);
    }
  });
  const leading = median(gaps) || bodySize * 1.2;
  const lefts = new Map<string, number>();
  const widths = new Map<string, number>();
  const groups = new Map<string, Line[]>();
  for (const line of lines.filter((candidate) => candidate.size <= bodySize * 1.15)) {
    const key = `${String(line.page)}|${String(line.column)}`;
    const group = groups.get(key);
    if (group) group.push(line);
    else groups.set(key, [line]);
  }
  for (const [key, group] of groups) {
    lefts.set(
      key,
      percentile(
        group.map((line) => line.x),
        0.1,
      ),
    );
    widths.set(
      key,
      percentile(
        group.map((line) => line.right - line.x),
        0.8,
      ),
    );
  }

  const paragraphs: Paragraph[] = [];
  let text = '';
  let page = 0;
  let previous: Line | undefined;
  const flush = () => {
    if (text) paragraphs.push({ text, page, heading: false });
    text = '';
  };

  for (const line of lines) {
    // Words in larger type; a big symbol in a formula (∑, a brace) is not a heading.
    if (line.size > bodySize * 1.15 && line.text.length <= 120 && /\p{L}.*\p{L}/u.test(line.text)) {
      flush();
      paragraphs.push({ text: line.text, page: line.page, heading: true });
      previous = undefined;
      continue;
    }
    const key = `${String(line.page)}|${String(line.column)}`;
    const left = lefts.get(key) ?? line.x;
    const width = widths.get(key) ?? line.right - line.x;
    const sameColumn = previous && previous.page === line.page && previous.column === line.column;
    const gap = sameColumn && previous ? previous.y - line.y : leading;
    const indented = line.x - left > bodySize * 0.8;
    const shortEnd =
      previous !== undefined &&
      previous.right - previous.x < width * 0.8 &&
      /[.!?:;"'”’)\]]$/.test(previous.text);
    if (!text || gap > leading * 1.6 || indented || shortEnd || gap < 0) {
      flush();
      text = line.text;
      page = line.page;
    } else {
      text = join(text, line.text, words);
    }
    previous = line;
  }
  flush();
  return paragraphs;
}

export interface OutlineStart {
  readonly title: string;
  readonly page: number;
}

/**
 * Chapters from the outline when there is one; else from heading lines; else one per 20 pages.
 * A heading starts its chapter and is typed like the rest of the text.
 */
export function chaptersOf(
  paragraphs: readonly Paragraph[],
  outline: readonly OutlineStart[],
  pageCount: number,
): Chapter[] {
  const text = paragraphs;
  const starts = [...new Map(outline.map((start) => [start.page, start])).values()].sort(
    (a, b) => a.page - b.page,
  );
  if (starts.length) {
    const chapters: Chapter[] = [];
    const before = text.filter((paragraph) => paragraph.page < (starts[0]?.page ?? 0));
    if (before.length)
      chapters.push({
        title: 'Front matter',
        paragraphs: before.map((p) => p.text),
        skipped: true,
      });
    starts.forEach((start, index) => {
      const end = starts[index + 1]?.page ?? Infinity;
      const inside = text.filter(
        (paragraph) => paragraph.page >= start.page && paragraph.page < end,
      );
      chapters.push({
        title: start.title,
        paragraphs: inside.map((p) => p.text),
        skipped: looksLikeMatter(start.title),
      });
    });
    return chapters;
  }

  const headings = paragraphs.filter((paragraph) => paragraph.heading);
  if (headings.length >= 2) {
    const chapters: { title: string; paragraphs: string[]; skipped: boolean }[] = [
      { title: 'Front matter', paragraphs: [], skipped: true },
    ];
    for (const paragraph of paragraphs) {
      if (paragraph.heading)
        chapters.push({
          title: paragraph.text,
          paragraphs: [paragraph.text],
          skipped: looksLikeMatter(paragraph.text),
        });
      else chapters.at(-1)?.paragraphs.push(paragraph.text);
    }
    return chapters;
  }

  const chapters: Chapter[] = [];
  for (let first = 0; first < pageCount; first += 20) {
    const last = Math.min(pageCount, first + 20);
    const inside = text.filter((paragraph) => paragraph.page >= first && paragraph.page < last);
    chapters.push({
      title: `Pages ${String(first + 1)}–${String(last)}`,
      paragraphs: inside.map((p) => p.text),
      skipped: false,
    });
  }
  return chapters;
}

/** Mostly pages without a text layer: pictures of pages, which need text recognition first. */
export function looksScanned(pages: readonly PageText[]): boolean {
  if (!pages.length) return false;
  const empty = pages.filter(
    (page) =>
      page.runs
        .map((run) => run.text)
        .join('')
        .replace(/\s/g, '').length < 20,
  );
  return empty.length > pages.length / 2;
}
