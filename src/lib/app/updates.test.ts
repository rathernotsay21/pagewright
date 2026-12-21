import { describe, expect, it, vi } from 'vitest';
import { createMemoryPlatform, previewUpdateNotes } from '../platform/memory';
import type { Outcome, Platform, UpdateProgress, WebProblem } from '../platform/types';
import { defaultSettings } from './settings';
import { changesIn, checkDue, checkEveryMs, Updates } from './updates.svelte';

function setUp(platform: Platform = createMemoryPlatform({ os: 'linux', update: '0.6.26' })) {
  const problems: string[] = [];
  const checked: number[] = [];
  const updates = new Updates(
    platform,
    (problem) => problems.push(problem),
    (at) => checked.push(at),
  );
  return { platform, updates, problems, checked };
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
    const { updates, checked } = setUp();
    expect(updates.state).toEqual({ kind: 'idle' });
    await updates.check(1000);
    expect(updates.state).toEqual({
      kind: 'available',
      update: { version: '0.6.26', notes: previewUpdateNotes },
    });
    expect(checked).toEqual([1000]);
  });

  it('says when this is the latest version', async () => {
    const { updates } = setUp(createMemoryPlatform({ os: 'linux' }));
    await updates.check();
    expect(updates.state).toEqual({ kind: 'latest' });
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
});
