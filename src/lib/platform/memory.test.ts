import { describe, expect, it } from 'vitest';
import { createMemoryPlatform, memoryOptionsFromLocation } from './memory';

const macAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15';
const windowsAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const linuxAgent = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15';

describe('memoryOptionsFromLocation', () => {
  it('guesses the system from the browser', () => {
    expect(memoryOptionsFromLocation('', macAgent).os).toBe('macos');
    expect(memoryOptionsFromLocation('', windowsAgent).os).toBe('windows');
    expect(memoryOptionsFromLocation('', linuxAgent).os).toBe('linux');
  });

  it('can preview the free classics offline or with the starter shelf hidden', () => {
    expect(memoryOptionsFromLocation('?os=linux&web=offline&starter=hidden', macAgent)).toEqual({
      os: 'linux',
      settings: { showStarterShelf: 'false', welcomeBookAdded: 'true', updatesAsked: 'true' },
      web: 'offline',
    });
  });

  it('lets the address choose the system and theme', () => {
    expect(memoryOptionsFromLocation('?os=linux&theme=ink', macAgent)).toEqual({
      os: 'linux',
      settings: { theme: '"ink"', welcomeBookAdded: 'true', updatesAsked: 'true' },
    });
  });

  it('can ask about updates, or start with them on and a newer version out', () => {
    expect(memoryOptionsFromLocation('?updates=ask', linuxAgent).settings).toEqual({
      welcomeBookAdded: 'true',
    });
    expect(memoryOptionsFromLocation('?updates=on&update=0.6.26', linuxAgent)).toEqual({
      os: 'linux',
      settings: { welcomeBookAdded: 'true', updatesAsked: 'true', checkForUpdates: 'true' },
      update: '0.6.26',
    });
  });

  it('ignores an unknown system', () => {
    expect(memoryOptionsFromLocation('?os=amiga', linuxAgent).os).toBe('linux');
  });
});

describe('createMemoryPlatform', () => {
  it('keeps saved settings', async () => {
    const platform = createMemoryPlatform({ os: 'linux' });
    await platform.saveSetting('theme', '"sepia"');
    expect(await platform.loadSettings()).toEqual({ ok: true, value: { theme: '"sepia"' } });
  });
});
