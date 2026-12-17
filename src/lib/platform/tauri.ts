import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isCommand } from '../app/commands';
import type { OS, Outcome, Platform, StorageError } from './types';

interface AppInfo {
  os: OS;
  version: string;
}

/** Rust commands reject with a serialized `StorageError` (src-tauri/src/storage.rs). */
function isStorageError(value: unknown): value is StorageError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    'message' in value &&
    (value.kind === 'unavailable' || value.kind === 'failed') &&
    typeof value.message === 'string'
  );
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await invoke<T>(command, args) };
  } catch (error: unknown) {
    return {
      ok: false,
      error: isStorageError(error) ? error : { kind: 'failed', message: String(error) },
    };
  }
}

export async function createTauriPlatform(): Promise<Platform> {
  const info = await invoke<AppInfo>('app_info');
  const window = getCurrentWindow();
  return {
    os: info.os,
    version: info.version,
    menuBar: info.os === 'macos',
    pageShortcuts: info.os !== 'macos',
    loadSettings: () => call<Record<string, string>>('settings_load'),
    saveSetting: (key, value) => call<null>('setting_save', { key, value }),
    onMenuCommand: (handler) =>
      listen<string>('menu-command', (event) => {
        if (isCommand(event.payload)) handler(event.payload);
      }),
    toggleFullscreen: async () => {
      await window.setFullscreen(!(await window.isFullscreen()));
    },
    onFullscreenChange: (handler) =>
      window.onResized(() => {
        void window.isFullscreen().then(handler);
      }),
    quit: () => window.close(),
  };
}
