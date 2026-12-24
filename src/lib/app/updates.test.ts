import { describe, expect, it, vi } from 'vitest';
import { createMemoryPlatform, previewUpdateNotes } from '../platform/memory';
import type {
  AvailableUpdate,
  Outcome,
  Platform,
  UpdateProgress,
  WebProblem,
} from '../platform/types';
import { defaultSettings } from './settings';
import {
  askAgainMs,
  askDue,
  changesIn,
  checkDue,
  checkEveryMs,
  isNewer,
  putOffToday,
  Updates,
} from './updates.svelte';

function setUp(
  platform: Platform = createMemoryPlatform({ os: 'linux', update: '0.6.26' }),
  waiting: AvailableUpdate | null = null,
) {
  const problems: string[] = [];
  const checked: number[] = [];
  const found: (string | undefined)[] = [];
  const updates = new Updates(
    platform,
    (problem) => problems.push(problem),
    (at, newer) => {
      checked.push(at);
      found.push(newer?.version);
    },
    waiting,
  );
  return { platform, updates, problems, checked, found };
}

describe('checkDue', () => {
  const day = checkEveryMs;

  it('is off until the person turns it on', () => {
    expect(defaultSettings.checkForUpdates).toBe(false);
    expect(checkDue(false, 0, 10 * day)).toBe(false);
  });

  it('runs once a day', () => {
    expect(checkDue(true, 0, 10 * day)).toBe(true);
    expect(checkDue(true, 10 * day, 10 * day + day - 1)).toBe(false);
    expect(checkDue(true, 10 * day, 11 * day)).toBe(true);
  });

  it('runs when the clock went back past the last check', () => {
    expect(checkDue(true, 10 * day, 9 * day)).toBe(true);
  });
});

describe('askDue', () => {
  it('asks at first, then a month after Not now', () => {
    expect(askDue(0, 1000)).toBe(true);
    expect(askDue(1000, 1000)).toBe(false);
    expect(askDue(1000, 1000 + askAgainMs - 1)).toBe(false);
    expect(askDue(1000, 1000 + askAgainMs)).toBe(true);
  });

  it('asks when the clock went back past Not now', () => {
    expect(askDue(askAgainMs, 1000)).toBe(true);
  });
});

describe('putOffToday', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();

  it('lasts until the next calendar day', () => {
    expect(putOffToday(0, at(24, 9))).toBe(false);
    expect(putOffToday(at(24, 9), at(24, 23))).toBe(true);
    expect(putOffToday(at(24, 23), at(25, 7))).toBe(false);
  });
});

describe('isNewer', () => {
  it.each([
    ['0.6.41', '0.6.40', true],
    ['0.10.0', '0.9.9', true],
    ['1.0', '0.9.9', true],
    ['0.6.40', '0.6.40', false],
    ['0.6.9', '0.6.40', false],
    ['1.0', '1.0.0', false],
    ['0.6.41', 'preview', false],
  ])('%s after %s: %s', (a, b, expected) => {
    expect(isNewer(a, b)).toBe(expected);
  });
});

describe('changesIn', () => {
  it('lists a CHANGELOG entry’s changes', () => {
    expect(changesIn(previewUpdateNotes)).toEqual([
      'Stats load faster with years of practice',
      'Fixed: Ctrl+F in a long library',
    ]);
    expect(changesIn('Some text\n\n* A star item\n-not a list')).toEqual(['A star item']);
  });
});

describe('Updates', () => {
  it('finds a newer version and saves when GitHub answered', async () => {
    const { updates, checked, found } = setUp();
    expect(updates.state).toEqual({ kind: 'idle' });
    await updates.check(1000);
    expect(updates.state).toEqual({
      kind: 'available',
      update: { version: '0.6.26', notes: previewUpdateNotes },
    });
    expect(checked).toEqual([1000]);
    expect(found).toEqual(['0.6.26']);
  });

  it('says when this is the latest version', async () => {
    const { updates, found } = setUp(createMemoryPlatform({ os: 'linux' }));
    await updates.check();
    expect(updates.state).toEqual({ kind: 'latest' });
    expect(found).toEqual([undefined]);
  });

  it('doesn’t count a check that couldn’t reach GitHub', async () => {
    const { updates, checked } = setUp(createMemoryPlatform({ os: 'linux', web: 'offline' }));
    await updates.check();
    expect(updates.state).toEqual({ kind: 'failed' });
    expect(checked).toEqual([]);
  });

  it('shows the download, then installing', async () => {
    const { updates } = setUp();
    await updates.check();
    updates.asking = true;
    const seen: string[] = [];
    const install = updates.install();
    expect(updates.asking).toBe(false);
    await vi.waitFor(() => {
      const { state } = updates;
      const label = state.kind === 'downloading' ? `${String(state.percent)}%` : state.kind;
      if (seen.at(-1) !== label) seen.push(label);
      expect(state.kind).toBe('installing');
    });
    await install;
    expect(seen.at(-1)).toBe('installing');
    expect(seen.some((label) => label.endsWith('%'))).toBe(true);
  });

  it('turns download sizes into a percentage and reports a failed install', async () => {
    const progress: UpdateProgress[] = [];
    let finish: (outcome: Outcome<null, WebProblem>) => void = () => undefined;
    const platform: Platform = {
      ...createMemoryPlatform({ os: 'linux', update: '0.6.26' }),
      installUpdate: (onprogress) => {
        const report = (step: UpdateProgress) => {
          progress.push(step);
          onprogress(step);
        };
        report({ kind: 'downloading', downloaded: 0, total: null });
        report({ kind: 'downloading', downloaded: 31, total: 50 });
        return new Promise((resolve) => (finish = resolve));
      },
    };
    const { updates, problems } = setUp(platform);
    await updates.check();
    const install = updates.install();
    expect(updates.state).toMatchObject({ kind: 'downloading', percent: 62 });
    // A second check while installing does nothing.
    await updates.check();
    expect(updates.state.kind).toBe('downloading');

    finish({ ok: false, error: { kind: 'failed', message: 'Password not given' } });
    await install;
    expect(updates.state.kind).toBe('available');
    expect(problems).toEqual([
      'Pagewright couldn’t install 0.6.26, so nothing changed. Try again, or download it from the releases page. (Password not given)',
    ]);
    expect(progress).toHaveLength(2);
  });

  describe('with a version saved from an earlier launch', () => {
    const waiting = { version: '0.6.26', notes: previewUpdateNotes };

    it('offers it without asking GitHub, and asks only to install it', async () => {
      const { updates, checked } = setUp(undefined, waiting);
      expect(updates.state).toEqual({ kind: 'available', update: waiting });
      expect(checked).toEqual([]);
      await updates.install(1000);
      expect(checked).toEqual([1000]);
      expect(updates.state.kind).toBe('installing');
    });

    it('keeps offering it when a check can’t reach GitHub', async () => {
      const platform = createMemoryPlatform({ os: 'linux', web: 'offline' });
      const { updates, problems } = setUp(platform, waiting);
      const check = updates.check();
      expect(updates.state.kind).toBe('available');
      await check;
      expect(updates.state.kind).toBe('available');
      expect(problems).toEqual([]);
      await updates.install();
      expect(updates.state.kind).toBe('available');
      expect(problems).toEqual([
        'Pagewright couldn’t reach GitHub to download 0.6.26, so nothing changed. Try again when you’re online. (No connection)',
      ]);
    });

    it('asks again before installing one that came out since', async () => {
      const { updates } = setUp(createMemoryPlatform({ os: 'linux', update: '0.6.27' }), waiting);
      await updates.install();
      expect(updates.state).toMatchObject({ kind: 'available', update: { version: '0.6.27' } });
      expect(updates.asking).toBe(true);
      await updates.install();
      expect(updates.state).toMatchObject({ kind: 'installing', update: { version: '0.6.27' } });
    });

    it('says so when it is no longer offered', async () => {
      const { updates, problems, found } = setUp(createMemoryPlatform({ os: 'linux' }), waiting);
      await updates.install();
      expect(updates.state).toEqual({ kind: 'latest' });
      expect(problems).toEqual(['0.6.26 isn’t offered any more, so nothing changed.']);
      expect(found).toEqual([undefined]);
    });

    it('installs once when a check is still on its way', async () => {
      const { updates, checked } = setUp(undefined, waiting);
      const check = updates.check();
      await updates.install();
      await check;
      expect(updates.state.kind).toBe('installing');
      expect(checked).toHaveLength(1);
    });
  });
});
