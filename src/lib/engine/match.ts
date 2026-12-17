/** How strictly a typed character must match the book's character. */
export interface MatchOptions {
  /** Accept "e" for "é": compare after removing combining marks. */
  readonly ignoreAccents: boolean;
  readonly ignoreCase: boolean;
}

// The book keeps its curly quotes and dashes on screen; the plain keyboard key stands in for each.
const singleQuotes = new Set(["'", '‘', '’', '‚', '‛', '′', 'ʼ']);
const doubleQuotes = new Set(['"', '“', '”', '„', '‟', '″', '«', '»']);
const dashes = new Set(['-', '–', '—', '―', '‒', '−']);
const equivalents = [singleQuotes, doubleQuotes, dashes];

const combiningMarks = /\p{M}/gu;

function fold(char: string, options: MatchOptions): string {
  let folded = char;
  if (options.ignoreAccents) folded = folded.normalize('NFD').replace(combiningMarks, '');
  if (options.ignoreCase) folded = folded.toLocaleLowerCase();
  return folded;
}

export function matches(expected: string, typed: string, options: MatchOptions): boolean {
  const a = expected.normalize('NFC');
  const b = typed.normalize('NFC');
  if (a === b) return true;
  if (equivalents.some((set) => set.has(a) && set.has(b))) return true;
  return fold(a, options) === fold(b, options);
}

// Keys found on ordinary keyboards beyond letters and digits, including what dead keys and
// input methods produce. Anything else (†, §, ½, ×) is shown but skipped by the caret.
const keyboardSymbols = new Set(Array.from('`~!@#$%^&*()_+=[]{}\\|;:,.<>/?'));
const letterOrDigit = /^[\p{L}\p{M}\p{Nd}]+$/u;

export function isTypable(char: string): boolean {
  return (
    char === ' ' ||
    letterOrDigit.test(char) ||
    keyboardSymbols.has(char) ||
    equivalents.some((set) => set.has(char))
  );
}

const punctuation = /^\p{P}$/u;

export function isPunctuation(char: string): boolean {
  return punctuation.test(char);
}
