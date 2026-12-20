import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

/** The color tokens declared directly in one theme's block of tokens.css. */
function themeColors(theme: string): Map<string, string> {
  const start = css.indexOf(`:root[data-theme='${theme}'] {`);
  const block = css.slice(start, css.indexOf('}', start));
  return new Map(
    [...block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [
      m[1] ?? '',
      m[2] ?? '',
    ]),
  );
}

const readable = [
  'ink',
  'text-secondary',
  'text-untyped',
  'accent',
  'error',
  'error-colorblind',
] as const;

describe.each(['clay', 'clay-dark', 'paper', 'sepia', 'ink', 'slate', 'terminal'])(
  'the %s theme',
  (theme) => {
    const colors = themeColors(theme);

    it('declares every readable color', () => {
      for (const name of readable) expect(colors.get(name), name).toMatch(/^#/);
    });

    it.each(readable)('keeps %s at WCAG AA (4.5:1) on the page and on surfaces', (name) => {
      const color = colors.get(name) ?? '';
      for (const background of ['page', 'surface']) {
        expect(contrast(color, colors.get(background) ?? '')).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('keeps text on the accent readable', () => {
      expect(
        contrast(colors.get('on-accent') ?? '', colors.get('accent') ?? ''),
      ).toBeGreaterThanOrEqual(4.5);
    });
  },
);
