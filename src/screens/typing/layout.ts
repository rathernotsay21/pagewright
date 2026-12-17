import type { PageChar } from '../../lib/engine/page';

export type Token =
  | { readonly kind: 'word'; readonly indices: readonly number[] }
  | { readonly kind: 'space'; readonly index: number }
  | { readonly kind: 'line-break'; readonly index: number };

export interface Block {
  readonly tokens: readonly Token[];
  /** The break typed to move on to the next paragraph, if there is one. */
  readonly end: number | undefined;
}

/** Groups a page's characters into paragraphs of unbreakable words, spaces and line breaks. */
export function layOut(chars: readonly PageChar[]): Block[] {
  const blocks: Block[] = [];
  let tokens: Token[] = [];
  let word: number[] = [];
  const endWord = () => {
    if (word.length) tokens.push({ kind: 'word', indices: word });
    word = [];
  };
  chars.forEach((char, index) => {
    if (char.word >= 0) {
      word.push(index);
      return;
    }
    endWord();
    if (char.kind === 'space') tokens.push({ kind: 'space', index });
    else if (char.endsParagraph) {
      blocks.push({ tokens, end: index });
      tokens = [];
    } else tokens.push({ kind: 'line-break', index });
  });
  endWord();
  blocks.push({ tokens, end: undefined });
  return blocks;
}
