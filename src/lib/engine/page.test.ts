import { describe, expect, it } from 'vitest';
import { buildPage, wordTexts } from './page';

const build = (paragraphs: string[], skipPunctuation = false) =>
  buildPage({ paragraphs }, { skipPunctuation });

describe('buildPage', () => {
  it('numbers words and puts breaks between paragraphs', () => {
    const page = build(['Hi there.', 'Bye'], false);
    expect(page.map((c) => c.char).join('')).toBe('Hi there.\nBye');
    expect(page.map((c) => c.kind)).toEqual([
      'letter', 'letter', 'space',
      'letter', 'letter', 'letter', 'letter', 'letter', 'letter',
      'break',
      'letter', 'letter', 'letter',
    ]); // prettier-ignore
    expect(wordTexts(page)).toEqual(['Hi', 'there.', 'Bye']);
  });

  it('treats a line break inside a paragraph as a break', () => {
    const page = build(['One line\nanother']);
    expect(page.filter((c) => c.kind === 'break')).toHaveLength(1);
    expect(wordTexts(page)).toEqual(['One', 'line', 'another']);
  });

  it('skips characters a keyboard can’t type', () => {
    const page = build(['Note† ½ cup']);
    expect(page.filter((c) => c.kind === 'skip').map((c) => c.char)).toEqual(['†', '½']);
  });

  it('skips punctuation when asked', () => {
    const page = build(['Don’t, stop.'], true);
    expect(page.filter((c) => c.kind === 'skip').map((c) => c.char)).toEqual(['’', ',', '.']);
  });

  it('composes decomposed letters', () => {
    expect(build(['e\u0301']).map((c) => c.char)).toEqual(['é']);
  });
});
