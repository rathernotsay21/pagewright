import { describe, expect, it, vi } from 'vitest';
import { createMemoryPlatform } from '../platform/memory';
import { backupName, LibraryData } from './data.svelte';

function setUp() {
  const platform = createMemoryPlatform({ os: 'linux' });
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  const problems: string[] = [];
  const reload = vi.fn();
  const data = new LibraryData(platform, (problem) => problems.push(problem), reload, storage);
  return { platform, storage, problems, reload, data };
}

describe('backupName', () => {
  it('names a backup by the day it was made', () => {
    expect(backupName(new Date(2026, 11, 4, 23, 30).getTime())).toBe(
      'pagewright-2026-12-04.backup',
    );
  });
});

describe('LibraryData', () => {
  it('reloads after a restore and then offers Undo, which reloads again', async () => {
    const { data, reload, storage } = setUp();
    await data.choose();
    const chosen = data.chosen;
    expect(chosen?.name).toBe('pagewright-backup.backup');
    if (!chosen) return;

    await data.restore(chosen);
    expect(data.chosen).toBeUndefined();
    expect(reload).toHaveBeenCalledTimes(1);

    // The reloaded app.
    const after = new LibraryData(createMemoryPlatform({ os: 'linux' }), () => {}, reload, storage);
    after.announce();
    expect(after.note?.message).toMatch(/^Restored the .+ backup\.$/);
    expect(after.note?.action?.label).toBe('Undo');
    after.note?.action?.run();
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(2);
    });

    const undone = new LibraryData(
      createMemoryPlatform({ os: 'linux' }),
      () => {},
      reload,
      storage,
    );
    undone.announce();
    expect(undone.note).toEqual({ message: 'Your library is back as it was before the restore.' });
    // Said once.
    undone.show(undefined);
    undone.announce();
    expect(undone.note).toBeUndefined();
  });

  it('says how many books a backup holds and when it was made', async () => {
    const { data } = setUp();
    expect(await data.backUp(1234)).toBe(1234);
    expect(data.note).toEqual({ message: 'Backed up 0 books.' });
  });

  it('starts statistics over', async () => {
    const { data, platform } = setUp();
    await platform.addRun({
      kind: 'test',
      bookId: null,
      seconds: 60,
      activeMs: 60000,
      characters: 300,
      correct: 290,
      keystrokes: 310,
      mistakes: 10,
      wpm: 58,
      rawWpm: 60,
      accuracy: 0.97,
    });
    await platform.earn('first-test');
    expect(await data.resetStats()).toBe(true);
    expect(await platform.history()).toEqual({ ok: true, value: [] });
    expect(await platform.achievements()).toEqual({ ok: true, value: [] });
    expect(data.note?.message).toBe('Statistics start over from today.');
  });

  it('reports a backup that could not be read', async () => {
    const { data, platform, problems } = setUp();
    platform.chooseBackup = () =>
      Promise.resolve({
        ok: false,
        error: { kind: 'failed', message: 'That file isn’t a Pagewright backup.' },
      });
    await data.choose();
    expect(data.chosen).toBeUndefined();
    expect(problems).toEqual(['That file isn’t a Pagewright backup.']);
  });
});
