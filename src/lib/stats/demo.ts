import type { KeyTotals } from '../engine/session';
import type { Typed, WeakSpots } from './types';
import type { Random } from './weak';

/** A small seeded generator, so previews and tests see the same months every time. */
export function seeded(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const day = 86_400_000;

/**
 * Months of made-up typing ending `now` (five unless `days` says otherwise), for the browser
 * preview (?practice=demo, or ?practice=years for three years) and the statistics screen tests.
 * Speed climbs from about 38 to 58 wpm; most days have a page or two.
 */
export function demoPractice(now: number, days = 150): { history: Typed[]; weak: WeakSpots } {
  const random = seeded(7);
  const history: Typed[] = [];
  for (let back = days; back >= 0; back--) {
    // The last 12 days in a row, so the streak shows; before that, most days.
    if (back > 12 && random() < 0.3) continue;
    const progress = (days - back) / days;
    const evening = now - back * day - (now % day) + 19 * 3_600_000;
    const at = Math.min(now - 60_000, evening);
    const pages = 1 + Math.floor(random() * 3);
    for (let i = 0; i < pages; i++) {
      const wpm = 38 + progress * 20 + (random() - 0.5) * 8;
      const characters = 900 + Math.floor(random() * 300);
      const activeMs = (characters / 5 / wpm) * 60_000;
      history.push({
        kind: 'page',
        bookId: 1000 + (back % 3),
        detail: Math.floor(back / 10),
        finishedAt: at - (pages - i) * 600_000,
        activeMs,
        characters,
        correct: Math.round(characters * 0.97),
        wpm,
        accuracy: Math.min(0.995, 0.93 + progress * 0.04 + (random() - 0.5) * 0.02),
      });
    }
    if (back % 9 === 0) {
      const seconds = [30, 60, 120, 300][back % 4] ?? 60;
      const wpm = 42 + progress * 22 + (random() - 0.5) * 6;
      history.push({
        kind: 'test',
        bookId: null,
        detail: seconds,
        finishedAt: at,
        activeMs: seconds * 1000,
        characters: Math.round((wpm * 5 * seconds) / 60),
        correct: Math.round((wpm * 5 * seconds) / 60),
        wpm,
        accuracy: 0.95 + random() * 0.04,
      });
    }
  }
  history.sort((a, b) => a.finishedAt - b.finishedAt);

  const totals = (attempts: number, rate: number, ms: number): KeyTotals => ({
    attempts,
    misses: Math.round(attempts * rate),
    timedMs: ms * attempts,
    timedAttempts: attempts,
  });
  const keys = "abcdefghijklmnopqrstuvwxyz,.;'-".split('').map((key): [string, KeyTotals] => {
    const hard = 'qzxpbv;-'.includes(key);
    return [
      key,
      totals(400 + Math.floor(random() * 3000), (hard ? 0.06 : 0.015) + random() * 0.02, 180),
    ];
  });
  keys.push(['space', totals(9000, 0.01, 150)]);
  const pairs = [
    'th',
    'he',
    'in',
    'er',
    'an',
    'nd',
    'ou',
    'ce',
    'br',
    'ny',
    'mb',
    'xp',
    'qu',
    'ld',
    'wh',
  ].map((pair, index): [string, KeyTotals] => [
    pair,
    totals(60 + index * 7, 0.02, 140 + index * 14),
  ]);
  const words = [
    'curiosity',
    'remarkable',
    'conversation',
    'particularly',
    'waistcoat',
    'considering',
    'occurred',
    'Antipathies',
    'marmalade',
    'neighbouring',
  ].map((word, index) => ({ word, misses: 9 - Math.min(index, 8) }));
  return { history, weak: { keys, pairs, words } };
}
