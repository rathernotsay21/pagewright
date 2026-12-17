import { describe, expect, it } from 'vitest';
import { seeded } from './demo';
import { charactersFor, passageFrom } from './passage';

const paragraph = (n: number) => `Paragraph ${String(n)} ${'word '.repeat(40).trim()}.`;
const chapter = (title: string, count: number, skipped = false) => ({
  title,
  skipped,
  text: [title, ...Array.from({ length: count }, (_, i) => paragraph(i))].join('\n\n'),
});

describe('test passages', () => {
  it('asks for enough text for a fast typist', () => {
    expect(charactersFor(60)).toBe(825);
    expect(charactersFor(300)).toBe(4125);
  });

  it('takes whole paragraphs, without the heading, long enough to fill the test', () => {
    const chapters = [chapter('One', 40), chapter('Contents', 40, true)];
    for (let seed = 0; seed < 20; seed++) {
      const passage = passageFrom(chapters, 1000, seeded(seed));
      expect(passage?.chapter).toBe(0);
      const text = passage?.paragraphs.join(' ') ?? '';
      expect(text.length).toBeGreaterThanOrEqual(1000);
      expect(passage?.paragraphs).not.toContain('One');
      expect(passage?.paragraphs[0]).toMatch(/^Paragraph \d+ word/);
    }
  });

  it('gives what there is when the book is short, and nothing when it is empty', () => {
    expect(passageFrom([chapter('One', 2)], 5000, seeded(1))?.paragraphs).toHaveLength(2);
    expect(passageFrom([chapter('One', 0)], 100, seeded(1))).toBeUndefined();
  });
});
