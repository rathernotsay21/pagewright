import { describe, expect, it } from 'vitest';
import {
  clampReadingSize,
  defaultSettings,
  parseSettings,
  serializeSetting,
  stepReadingSize,
} from './settings';

describe('parseSettings', () => {
  it.each([
    ['nothing stored', {}, defaultSettings],
    [
      'valid values',
      { theme: '"ink"', readingSize: '26' },
      { ...defaultSettings, theme: 'ink', readingSize: 26 },
    ],
    [
      'typing options',
      { errorMode: '"stop"', caretStyle: '"block"', smoothCaret: 'false', idleSeconds: '10' },
      {
        ...defaultSettings,
        errorMode: 'stop',
        caretStyle: 'block',
        smoothCaret: false,
        idleSeconds: 10,
      },
    ],
    ['an unknown error mode', { errorMode: '"strict"', idleSeconds: '7' }, defaultSettings],
    ['a flag stored as text', { smoothCaret: '"no"' }, defaultSettings],
    [
      'the dyslexia-friendly font',
      { readingFont: '"opendyslexic"' },
      { ...defaultSettings, readingFont: 'opendyslexic' },
    ],
    ['an unknown font', { readingFont: '"Comic Sans"' }, defaultSettings],
    ['an unknown theme', { theme: '"neon"' }, defaultSettings],
    ['damaged JSON', { theme: '"ink', readingSize: 'big' }, defaultSettings],
    ['a size out of range', { readingSize: '90' }, { ...defaultSettings, readingSize: 32 }],
    ['a size off the step', { readingSize: '23' }, { ...defaultSettings, readingSize: 24 }],
    ['the wrong type', { readingSize: '"22"' }, defaultSettings],
    [
      'a daily goal and test length',
      { dailyGoal: '3', testLength: '120' },
      { ...defaultSettings, dailyGoal: 3, testLength: 120 },
    ],
    ['a goal out of range', { dailyGoal: '99' }, { ...defaultSettings, dailyGoal: 20 }],
    ['a fractional goal', { dailyGoal: '2.5' }, defaultSettings],
    ['an unknown test length', { testLength: '45' }, defaultSettings],
    [
      'the update choices',
      {
        checkForUpdates: 'true',
        updatesAsked: 'true',
        updatesNotNowAt: '1766300000000',
        lastUpdateCheck: '1766361600000',
        foundUpdate: '{"version":"0.6.26","notes":"- Faster"}',
        updateLaterAt: '1766361700000',
      },
      {
        ...defaultSettings,
        checkForUpdates: true,
        updatesAsked: true,
        updatesNotNowAt: 1766300000000,
        lastUpdateCheck: 1766361600000,
        foundUpdate: { version: '0.6.26', notes: '- Faster' },
        updateLaterAt: 1766361700000,
      },
    ],
    ['a found version without its notes', { foundUpdate: '{"version":"0.6.26"}' }, defaultSettings],
    ['no found version', { foundUpdate: 'null' }, defaultSettings],
    ['an unreadable check time', { lastUpdateCheck: '-5' }, defaultSettings],
  ])('reads %s', (_case, stored, expected) => {
    expect(parseSettings(stored)).toEqual(expected);
  });

  it('reads back what it writes', () => {
    const stored = { theme: serializeSetting('sepia'), readingSize: serializeSetting(18) };
    expect(parseSettings(stored)).toEqual({ ...defaultSettings, theme: 'sepia', readingSize: 18 });
  });
});

describe('reading size', () => {
  it.each([
    [22, 'bigger', 24],
    [32, 'bigger', 32],
    [22, 'smaller', 20],
    [16, 'smaller', 16],
    [30, 'reset', 22],
  ] as const)('%i made %s is %i', (size, direction, expected) => {
    expect(stepReadingSize(size, direction)).toBe(expected);
  });

  it('stays within 16 to 32 px', () => {
    expect(clampReadingSize(4)).toBe(16);
    expect(clampReadingSize(64)).toBe(32);
  });
});

describe('theme', () => {
  it('defaults to Paper, and reads the old "system" choice as Paper', () => {
    expect(parseSettings({}).theme).toBe('paper');
    expect(parseSettings({ theme: JSON.stringify('system') }).theme).toBe('paper');
    expect(parseSettings({ theme: JSON.stringify('terminal') }).theme).toBe('terminal');
  });

  it('keeps each book’s own theme and font, dropping ones it can’t read', () => {
    const stored = JSON.stringify({
      '3': { theme: 'terminal', readingFont: 'jetbrains-mono' },
      '4': { theme: 'neon', readingFont: 'jetbrains-mono' },
      '5': 'slate',
    });
    expect(parseSettings({ bookLooks: stored }).bookLooks).toEqual({
      '3': { theme: 'terminal', readingFont: 'jetbrains-mono' },
    });
    expect(parseSettings({ bookLooks: '[]' }).bookLooks).toEqual({});
  });
});
