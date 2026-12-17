import { describe, expect, it } from 'vitest';
import {
  cleanWords,
  formatAccuracy,
  formatCount,
  formatDuration,
  formatMinutes,
  formatWpm,
} from './format';

describe('format', () => {
  it('rounds speed to whole words', () => {
    expect(formatWpm(41.6)).toBe('42');
    expect(formatWpm(0)).toBe('0');
  });

  it('never shows a page with mistakes as 100%', () => {
    expect(formatAccuracy(1)).toBe('100%');
    expect(formatAccuracy(0.998)).toBe('99%');
    expect(formatAccuracy(0.956)).toBe('95%');
    expect(formatAccuracy(0)).toBe('0%');
  });

  it('writes durations as minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(600_400)).toBe('10:00');
  });

  it('cleans missed words', () => {
    expect(cleanWords(['“Oh', 'dear!', 'Oh', '—', 'rabbit-hole.'])).toEqual([
      'Oh',
      'dear',
      'rabbit-hole',
    ]);
  });

  it('writes time practiced in minutes and hours', () => {
    expect(formatMinutes(45_000)).toBe('45 sec');
    expect(formatMinutes(14 * 60_000 + 59_000)).toBe('14 min');
    expect(formatMinutes(185 * 60_000)).toBe('3 h 05 min');
  });

  it('groups thousands', () => {
    expect(formatCount(1234567.8)).toBe('1,234,567');
  });
});
