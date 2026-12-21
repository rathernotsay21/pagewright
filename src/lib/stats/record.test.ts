import { describe, expect, it } from 'vitest';
import { createMemoryPlatform } from '../platform/memory';
import { demoPractice } from './demo';
import { StatsRecord } from './record.svelte';

describe('StatsRecord', () => {
  it('reads the record, and announces each achievement once', async () => {
    const platform = createMemoryPlatform({ os: 'linux', practice: demoPractice(Date.now()) });
    const record = new StatsRecord(platform, () => {});
    await record.read();
    expect(record.history?.length).toBeGreaterThan(100);
    expect(record.earned).toEqual([]);

    const standing = { booksFinished: 0, goal: 1, chapterFinished: false };
    const first = await record.newlyEarned(standing);
    expect(first).toContain('streak-7');
    expect(await record.newlyEarned(standing)).toEqual([]);
    await record.read();
    expect(record.earned.map((entry) => entry.id).sort()).toEqual([...first].sort());
  });

  it('reads weak spots on demand', async () => {
    const record = new StatsRecord(
      createMemoryPlatform({ os: 'linux', practice: demoPractice(Date.now()) }),
      () => {},
    );
    expect((await record.weakSpots())?.words.length).toBeGreaterThan(0);
  });
});
