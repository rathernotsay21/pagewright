import { describe, expect, it } from 'vitest';
import { buildPage } from '../../lib/engine/page';
import { layOut } from './layout';

describe('layOut', () => {
  it('makes one block per paragraph, ending with its break', () => {
    const chars = buildPage({ paragraphs: ['Hi you', 'Roses\nred'] }, { skipPunctuation: false });
    expect(layOut(chars)).toEqual([
      {
        tokens: [
          { kind: 'word', indices: [0, 1] },
          { kind: 'space', index: 2 },
          { kind: 'word', indices: [3, 4, 5] },
        ],
        end: 6,
      },
      {
        tokens: [
          { kind: 'word', indices: [7, 8, 9, 10, 11] },
          { kind: 'line-break', index: 12 },
          { kind: 'word', indices: [13, 14, 15] },
        ],
        end: undefined,
      },
    ]);
  });

  it('places every character exactly once', () => {
    const chars = buildPage({ paragraphs: ['A b', 'c\nd e', 'f'] }, { skipPunctuation: false });
    const placed = layOut(chars).flatMap((block) => [
      ...block.tokens.flatMap((t) => (t.kind === 'word' ? t.indices : [t.index])),
      ...(block.end === undefined ? [] : [block.end]),
    ]);
    expect(placed).toEqual(chars.map((_, i) => i));
  });
});
