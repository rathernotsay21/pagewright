import type { OS, Outcome, Platform } from './types';

export interface MemoryPlatformOptions {
  readonly os: OS;
  readonly settings?: Readonly<Record<string, string>>;
}

/** Keeps everything in memory; used for browser previews and screen tests. */
export function createMemoryPlatform(options: MemoryPlatformOptions): Platform {
  const stored = new Map(Object.entries(options.settings ?? {}));
  const done: Outcome<null> = { ok: true, value: null };
  return {
    os: options.os,
    version: 'preview',
    // A Mac preview looks like the Mac app, but a browser has no menu bar to catch shortcuts.
    menuBar: options.os === 'macos',
    pageShortcuts: true,
    loadSettings: () => Promise.resolve({ ok: true, value: Object.fromEntries(stored) }),
    saveSetting: (key, value) => {
      stored.set(key, value);
      return Promise.resolve(done);
    },
    onMenuCommand: () => Promise.resolve(() => undefined),
    toggleFullscreen: async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    },
    onFullscreenChange: (handler) => {
      const onchange = () => {
        handler(document.fullscreenElement !== null);
      };
      document.addEventListener('fullscreenchange', onchange);
      return Promise.resolve(() => {
        document.removeEventListener('fullscreenchange', onchange);
      });
    },
    quit: () => Promise.resolve(),
  };
}

/**
 * Browser previews read their starting state from the address, e.g. `?os=linux&theme=ink`,
 * so every screen can be shown on either system and in any theme without the app shell.
 */
export function memoryOptionsFromLocation(
  search: string,
  userAgent: string,
): MemoryPlatformOptions {
  const params = new URLSearchParams(search);
  const requested = params.get('os');
  const os: OS =
    requested === 'linux' || requested === 'macos'
      ? requested
      : userAgent.includes('Mac OS X')
        ? 'macos'
        : 'linux';
  const settings: Record<string, string> = {};
  const theme = params.get('theme');
  if (theme !== null) settings['theme'] = JSON.stringify(theme);
  return { os, settings };
}
