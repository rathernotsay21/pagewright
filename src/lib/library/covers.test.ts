import { describe, expect, it } from 'vitest';
import { contrast } from '../ui/contrast';
import { coverColors, coverPalette, imageType, matchesSearch, titleSize } from './covers';

describe('generated covers', () => {
  it('uses inks that read on every cloth color', () => {
    for (const { cloth, ink } of coverPalette) {
      expect(contrast(cloth, ink), `${ink} on ${cloth}`).toBeGreaterThanOrEqual(7);
    }
  });

  it('gives a book the same color every time and spreads books across colors', () => {
    expect(coverColors('Emma', 'Jane Austen')).toBe(coverColors('Emma', 'Jane Austen'));
    const titles = Array.from({ length: 40 }, (_, i) => `Book ${String(i)}`);
    expect(new Set(titles.map((title) => coverColors(title, ''))).size).toBeGreaterThan(6);
  });

  it('shrinks long titles', () => {
    expect(titleSize('Emma')).toBe('large');
    expect(titleSize('Frankenstein')).toBe('medium');
    expect(titleSize('Incomprehensibilities')).toBe('small');
    expect(titleSize('The Strange Case of Dr Jekyll and Mr Hyde')).toBe('medium');
    expect(
      titleSize('The Life and Strange Surprizing Adventures of Robinson Crusoe, of York'),
    ).toBe('small');
  });
});

describe('imageType', () => {
  it('recognizes cover images by their first bytes', () => {
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image/png');
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(imageType(new TextEncoder().encode('<?xml version="1.0"?><svg/>'))).toBe(
      'image/svg+xml',
    );
    expect(imageType(new Uint8Array([1, 2, 3]))).toBe('application/octet-stream');
  });
});

describe('matchesSearch', () => {
  const book = { title: 'Les Misérables', author: 'Victor Hugo' };

  it('matches words from the title and author in any order, ignoring case and accents', () => {
    expect(matchesSearch(book, 'miserables')).toBe(true);
    expect(matchesSearch(book, 'hugo les')).toBe(true);
    expect(matchesSearch(book, '  ')).toBe(true);
    expect(matchesSearch(book, 'dumas')).toBe(false);
  });
});
