import type { Command } from '../app/commands';

export type OS = 'macos' | 'linux';

export type StorageError =
  | { readonly kind: 'unavailable'; readonly message: string }
  | { readonly kind: 'failed'; readonly message: string };

export type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: StorageError };

/**
 * Everything the interface needs from the computer it runs on.
 * The Tauri implementation is the app; the in-memory one backs browser previews and screen tests.
 */
export interface Platform {
  readonly os: OS;
  readonly version: string;
  /** True on macOS, where commands live in the system menu bar instead of a toolbar menu button. */
  readonly menuBar: boolean;
  /** True when the page must handle shortcuts itself; a real menu bar handles its own. */
  readonly pageShortcuts: boolean;
  loadSettings(): Promise<Outcome<Record<string, string>>>;
  saveSetting(key: string, value: string): Promise<Outcome<null>>;
  /** Commands chosen from the native menu. Returns a function that stops listening. */
  onMenuCommand(handler: (command: Command) => void): Promise<() => void>;
  toggleFullscreen(): Promise<void>;
  onFullscreenChange(handler: (fullscreen: boolean) => void): Promise<() => void>;
  quit(): Promise<void>;
}
