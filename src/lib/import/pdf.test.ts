import { describe, expect, it } from 'vitest';
import { bookOf, fixture, outline } from './fixtures';
import { importPdf } from './pdf';
import {
  linesOf,
  paragraphsOf,
  removeFurniture,
  vocabulary,
  type Line,
  type TextRun,
} from './pdf-layout';

const run = (text: string, x: number, y: number, size = 12): TextRun => ({
  text,
  x,
  y,
  width: text.length * size * 0.5,
  size,
});

describe('PDF layout', () => {
  it('joins runs on one baseline into a line', () => {
    const lines = linesOf(
      {
        width: 612,
        height: 792,
        runs: [run('Hello', 72, 700), run('world', 110, 700), run('Next', 72, 685)],
      },
      0,
    );
    expect(lines.map((line) => line.text)).toEqual(['Hello world', 'Next']);
  });

  it('reads a two-column page column by column', () => {
    const runs = [
      run('Title across both columns of the page here', 72, 740, 16),
      ...Array.from({ length: 6 }, (_, i) => [
        run(`L${String(i)}`, 72, 700 - i * 14),
        run(`R${String(i)}`, 330, 700 - i * 14),
      ]).flat(),
    ];
    const lines = linesOf({ width: 612, height: 792, runs }, 0);
    expect(lines.map((line) => line.text)).toEqual([
      'Title across both columns of the page here',
      'L0',
      'L1',
      'L2',
      'L3',
      'L4',
      'L5',
      'R0',
      'R1',
      'R2',
      'R3',
      'R4',
      'R5',
    ]);
  });

  it('drops running headers and page numbers repeated across pages', () => {
    const page = (n: number): Line[] =>
      linesOf(
        {
          width: 612,
          height: 792,
          runs: [
            run('A RUNNING HEAD', 200, 760),
            run(`Body text ${String(n)}`, 72, 600),
            run(String(n), 300, 40),
          ],
        },
        n,
      );
    const pages = removeFurniture([page(1), page(2), page(3), page(4)], [792, 792, 792, 792]);
    expect(pages.map((lines) => lines.map((line) => line.text))).toEqual([
      ['Body text 1'],
      ['Body text 2'],
      ['Body text 3'],
      ['Body text 4'],
    ]);
  });

  it('rejoins words hyphenated across lines only when the whole word exists', () => {
    const lines = linesOf(
      {
        width: 612,
        height: 792,
        runs: [
          run('She was consid-', 72, 700),
          run('ering a daisy-', 72, 686),
          run('chain; considering it all.', 72, 672),
        ],
      },
      0,
    );
    const words = vocabulary(lines);
    expect(paragraphsOf(lines, words).map((p) => p.text)).toEqual([
      'She was considering a daisy-chain; considering it all.',
    ]);
  });

  it('starts paragraphs at indents and wide gaps', () => {
    const lines = linesOf(
      {
        width: 612,
        height: 792,
        runs: [
          run('A long first line of text that fills the measure of the column', 72, 700),
          run('ends here.', 72, 686),
          run('An indented second paragraph begins here and fills the measure', 90, 672),
          run('and ends.', 72, 658),
          run('A third after a gap that fills the measure of the column too', 72, 620),
        ],
      },
      0,
    );
    expect(paragraphsOf(lines, vocabulary(lines)).map((p) => p.text)).toEqual([
      'A long first line of text that fills the measure of the column ends here.',
      'An indented second paragraph begins here and fills the measure and ends.',
      'A third after a gap that fills the measure of the column too',
    ]);
  });
});

describe('importPdf', () => {
  it('imports a book with an outline, running heads and hyphenation', async () => {
    const book = bookOf(await importPdf(fixture('alice-two-chapters.pdf'), 'alice.pdf'));
    expect(book.title).toBe("Alice's Adventures in Wonderland");
    expect(book.author).toBe('Lewis Carroll');
    expect(book.chapters.map((chapter) => chapter.title)).toEqual([
      'CHAPTER I. Down the Rabbit-Hole',
      'CHAPTER II. The Pool of Tears',
    ]);
    const [one] = book.chapters;
    expect(one?.paragraphs[0]).toBe('CHAPTER I. Down the Rabbit-Hole');
    expect(one?.paragraphs[1]).toMatch(
      /^Alice was beginning to get very tired of sitting by her sister on the bank/,
    );
    const all = book.chapters.flatMap((chapter) => chapter.paragraphs).join('\n');
    expect(all).not.toContain("ALICE'S ADVENTURES IN WONDERLAND");
    expect(all).not.toMatch(/\p{L}- \p{Ll}/u);
    expect(all).toContain('conversations');
    expect(outline(book)).toMatchSnapshot();
  });

  it('reads a two-column PDF in order and finds chapters from headings', async () => {
    const book = bookOf(await importPdf(fixture('two-column.pdf'), 'two-column.pdf'));
    expect(book.title).toBe('two-column');
    const body = book.chapters.filter((chapter) => !chapter.skipped);
    expect(body.map((chapter) => chapter.title)).toEqual([
      'CHAPTER III. A Caucus-Race and a Long Tale',
      'CHAPTER IV. The Rabbit Sends in a Little Bill',
    ]);
    expect(body[0]?.paragraphs[0]).toBe('CHAPTER III. A Caucus-Race and a Long Tale');
    expect(body[0]?.paragraphs[1]).toMatch(
      /^They were indeed a queer-looking party that assembled on the bank--the birds with draggled feathers/,
    );
    expect(body[0]?.paragraphs[2]).toMatch(
      /^The first question of course was, how to get dry again/,
    );
    expect(outline(book)).toMatchSnapshot();
  });

  it('explains that a scanned PDF needs text recognition', async () => {
    expect(await importPdf(fixture('scanned.pdf'), 'scanned.pdf')).toEqual({
      ok: false,
      problem: { kind: 'scanned' },
    });
  });

  it('calls a file that is not a PDF damaged', async () => {
    const result = await importPdf(new TextEncoder().encode('not a pdf'), 'x.pdf');
    expect(result.ok ? 'ok' : result.problem.kind).toBe('damaged');
  });
});
