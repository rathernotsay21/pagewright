import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const readable = [
  'ink',
  'text-secondary',
  'text-untyped',
  'accent',
  'error',
  'error-colorblind',
] as const;

describe.each(['paper', 'sepia', 'ink'])('the %s theme', (theme) => {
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
});
