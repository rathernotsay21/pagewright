import type { BookSummary } from './types';

/** Cloth colors for generated covers, each with an ink that reads on it (checked in covers.test.ts). */
export const coverPalette = [
  { cloth: '#2b4c6f', ink: '#f6efe2' },
  { cloth: '#6b2e2e', ink: '#f6efe2' },
  { cloth: '#284f44', ink: '#f6efe2' },
  { cloth: '#654915', ink: '#fbf6ec' },
  { cloth: '#4a3b6b', ink: '#f6efe2' },
  { cloth: '#3a3835', ink: '#f1e7d4' },
  { cloth: '#7a3524', ink: '#fbf6ec' },
  { cloth: '#1b4e5d', ink: '#f6efe2' },
  { cloth: '#d9c9a3', ink: '#2a241b' },
  { cloth: '#b8cbc0', ink: '#1f2a25' },
] as const;

export type CoverColors = (typeof coverPalette)[number];

/** The same title always gets the same color, so a book keeps its look between launches. */
export function coverColors(title: string, author: string): CoverColors {
  let hash = 0x811c9dc5;
  for (const char of `${title}\u0000${author}`) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return coverPalette[hash % coverPalette.length] ?? coverPalette[0];
}

/** Long titles get a smaller size so they fit the cover. */
export function titleSize(title: string): 'large' | 'medium' | 'small' {
  // A long word must fit on one line: "Frankenstein" shouldn't break mid-word.
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  if (title.length <= 18 && longest < 10) return 'large';
  if (title.length <= 48 && longest < 14) return 'medium';
  return 'small';
}

/** Image type from the file's first bytes, so a cover shows even when its stored type is missing. */
export function imageType(bytes: Uint8Array): string {
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  const head = new TextDecoder().decode(bytes.subarray(0, 256)).trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    return 'image/svg+xml';
  }
  return 'application/octet-stream';
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** True when every word of the query appears in the title or author, ignoring case and accents. */
export function matchesSearch(book: Pick<BookSummary, 'title' | 'author'>, query: string): boolean {
  const haystack = fold(`${book.title} ${book.author}`);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}
