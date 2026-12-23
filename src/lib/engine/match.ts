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
// The same key gives "." or "。", depending on the input method's mode. "," gives "，" in Chinese
// and "、" in Japanese. Wave dashes look alike, and a book may use either.
const stops = [new Set(['.', '。']), new Set([',', '，']), new Set([',', '、'])];
const waves = new Set(['~', '〜', '～']);
const equivalents = [singleQuotes, doubleQuotes, dashes, ...stops, waves];

const combiningMarks = /\p{M}/gu;

/** Chinese, Japanese and Korean full-width forms ("！" or "Ａ"), each with a plain key of its own. */
const fullWidth = /[！-～]/u;

function fold(char: string, options: MatchOptions): string {
  let folded = fullWidth.test(char) ? char.normalize('NFKC') : char;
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
// Marks that Chinese and Japanese input methods have keys for: 、。〈〉《》「」『』【】〔〕〜・ and ！（），：；？.
const asianPunctuation = /^[、。〈-】〔〕〜・！-～]$/u;

export function isTypable(char: string): boolean {
  return (
    char === ' ' ||
    letterOrDigit.test(char) ||
    keyboardSymbols.has(char) ||
    asianPunctuation.test(char) ||
    equivalents.some((set) => set.has(char))
  );
}

const punctuation = /^\p{P}$/u;

export function isPunctuation(char: string): boolean {
  return punctuation.test(char);
}

// Scripts an input method can type in. A preedit in one script over text in another (pinyin
// over Chinese, kana over kanji) can't be judged letter by letter until it is converted.
const scripts = [
  /\p{Script=Latin}/u,
  /\p{Script=Greek}/u,
  /\p{Script=Cyrillic}/u,
  /\p{Script=Hangul}/u,
  /\p{Script=Hiragana}/u,
  /\p{Script=Katakana}/u,
  /\p{Script=Han}/u,
  /\p{Script=Bopomofo}/u,
  /\p{Script=Thai}/u,
  /\p{Script=Arabic}/u,
  /\p{Script=Hebrew}/u,
  /\p{Script=Devanagari}/u,
];

function scriptOf(char: string): number {
  return scripts.findIndex((script) => script.test(char));
}

const han = /\p{Script=Han}/u;

/** Chinese characters (and Japanese kanji), which input methods pick from a list of guesses. */
export function isHan(char: string): boolean {
  return han.test(char);
}

/** False when the two letters are in different scripts; punctuation and digits fit any. */
export function sameScript(a: string, b: string): boolean {
  const x = scriptOf(a);
  const y = scriptOf(b);
  return x === -1 || y === -1 || x === y;
}

// Letters with a stroke don't decompose; Vietnamese Telex types "đ" as d, then d again.
const strokes: Record<string, string> = { đ: 'd\u0335', Đ: 'D\u0335' };

// Hangul double final consonants, as the two finals they're typed from.
const doubleFinals: Record<string, string> = {
  ᆪ: 'ᆨᆺ',
  ᆬ: 'ᆫᆽ',
  ᆭ: 'ᆫᇂ',
  ᆰ: 'ᆯᆨ',
  ᆱ: 'ᆯᆷ',
  ᆲ: 'ᆯᆸ',
  ᆳ: 'ᆯᆺ',
  ᆴ: 'ᆯᇀ',
  ᆵ: 'ᆯᇁ',
  ᆶ: 'ᆯᇂ',
  ᆹ: 'ᆸᆺ',
};
const hangulFinal = /[\u11A8-\u11C2]/u;

/** Splits a letter into the pieces an input method builds it from: base letters with their marks. */
function pieces(char: string, options: MatchOptions): { base: string; marks: string[] }[] {
  let spelled = (strokes[char] ?? char).normalize('NFKD');
  spelled = spelled.replace(/[\u11AA-\u11B9]/gu, (final) => doubleFinals[final] ?? final);
  if (options.ignoreCase) spelled = spelled.toLocaleLowerCase();
  const parts: { base: string; marks: string[] }[] = [];
  for (const piece of spelled) {
    const last = parts.at(-1);
    if (last && /\p{M}/u.test(piece)) last.marks.push(piece);
    else parts.push({ base: piece, marks: [] });
  }
  return parts;
}

/** True when two letters differ only in their marks: "a", "ă" and "ậ", or "d" and "đ". */
export function sameLetter(a: string, b: string): boolean {
  const [x, y] = [a, b].map((char) =>
    (strokes[char] ?? char).normalize('NFD').replace(combiningMarks, ''),
  );
  return x === y;
}

/**
 * True when a letter still being composed can turn into the book's letter: "e" or "ê" on its way
 * to "ệ" (marks come in any order), "d" to "đ", "ㅎ" or "하" to "한", or a dead key's mark waiting
 * for its letter. Korean input shows the next syllable's first consonant on this one for a moment
 * ("갑" while typing "가방"), so a trailing final consonant counts as on its way too.
 */
export function couldBecome(expected: string, composing: string, options: MatchOptions): boolean {
  if (/^[\p{Sk}\p{M}]$/u.test(composing)) return true;
  const target = pieces(expected, options);
  const sofar = pieces(composing, options);
  const fits = sofar.every((part, i) => {
    const goal = target[i];
    if (goal?.base !== part.base) return false;
    const left = [...goal.marks];
    return part.marks.every((mark) => {
      const at = left.indexOf(mark);
      if (at === -1) return false;
      left.splice(at, 1);
      return true;
    });
  });
  if (fits && sofar.length <= target.length) return true;
  const last = sofar.at(-1);
  if (!last || sofar.length < 2 || !hangulFinal.test(last.base)) return false;
  const shorter = sofar
    .slice(0, -1)
    .map((part) => part.base + part.marks.join(''))
    .join('');
  return couldBecome(expected, shorter.normalize('NFC'), options);
}
