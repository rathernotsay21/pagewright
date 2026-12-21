/** Whole words per minute; speeds aren't shown with decimals. */
export function formatWpm(wpm: number): string {
  return String(Math.round(wpm));
}

/** Accuracy as a whole percent, never rounded up to 100 unless it is 100. */
export function formatAccuracy(accuracy: number): string {
  const percent = accuracy * 100;
  return `${String(accuracy < 1 ? Math.min(99, Math.floor(percent)) : 100)}%`;
}

/** Minutes and seconds, e.g. 1:05. */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes)}:${String(seconds).padStart(2, '0')}`;
}

const edgePunctuation = /^\p{P}+|\p{P}+$/gu;

/** Missed words as people read them: no surrounding punctuation, each once, in page order. */
export function cleanWords(words: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const word of words) {
    const clean = word.replace(edgePunctuation, '');
    if (clean) seen.add(clean);
  }
  return [...seen];
}

/** Time practiced in words: 45 sec, 14 min, 3 h 05 min. */
export function formatMinutes(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return `${String(Math.round(ms / 1000))} sec`;
  if (minutes < 60) return `${String(minutes)} min`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')} min`;
}

const grouped = new Intl.NumberFormat('en-US');

/** Whole numbers with thousands separators. */
export function formatCount(count: number): string {
  return grouped.format(Math.floor(count));
}

/** Noon on a local day written YYYY-MM-DD, so formatting it never slips to the day before. */
export function dateOfDay(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
}

/** Dec 21 */
export const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

/** Dec 21, 2026 */
export const fullDate = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
