import { isPunctuation, isTypable } from './match';

/** A break is typed with Return (or Space, by setting); it ends a paragraph or a line of verse. */
export const breakChar = '\n';

export type CharKind = 'letter' | 'space' | 'break' | 'skip';

export interface PageChar {
  readonly char: string;
  readonly kind: CharKind;
  /** Index of the word this character belongs to; spaces and breaks belong to none (-1). */
  readonly word: number;
  /** True for the break between paragraphs, false for a line break inside one. */
  readonly endsParagraph: boolean;
}

export interface PageSource {
  /** Paragraphs in reading order; a "\n" inside one is a line break, as in poetry. */
  readonly paragraphs: readonly string[];
}

export interface BuildOptions {
  readonly skipPunctuation: boolean;
}

/** One entry per code point (NFC), with paragraph breaks between paragraphs. */
export function buildPage(source: PageSource, options: BuildOptions): PageChar[] {
  const chars: PageChar[] = [];
  let word = -1;
  let inWord = false;
  source.paragraphs.forEach((paragraph, index) => {
    if (index > 0) {
      chars.push({ char: breakChar, kind: 'break', word: -1, endsParagraph: true });
      inWord = false;
    }
    for (const char of paragraph.normalize('NFC')) {
      if (char === breakChar || char === ' ') {
        chars.push({
          char,
          kind: char === ' ' ? 'space' : 'break',
          word: -1,
          endsParagraph: false,
        });
        inWord = false;
        continue;
      }
      if (!inWord) {
        word += 1;
        inWord = true;
      }
      const skip = !isTypable(char) || (options.skipPunctuation && isPunctuation(char));
      chars.push({ char, kind: skip ? 'skip' : 'letter', word, endsParagraph: false });
    }
  });
  return chars;
}

/** The text of each word, for reporting the words a person missed. */
export function wordTexts(chars: readonly PageChar[]): string[] {
  const words: string[] = [];
  for (const { char, word } of chars) {
    if (word >= 0) words[word] = (words[word] ?? '') + char;
  }
  return words;
}
