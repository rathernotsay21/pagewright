import { commands, type Command } from './commands';
import type { OS } from '../platform/types';

/**
 * A key combination. `primary` is ⌘ on a Mac and Ctrl elsewhere; `control` is the Mac's ⌃ key.
 * `keys` lists every `KeyboardEvent.key` value that triggers it, since layouts differ (= and + share a key).
 */
export interface Shortcut {
  readonly command: Command;
  readonly keys: readonly string[];
  readonly primary: boolean;
  readonly control?: boolean;
  readonly shift?: boolean;
  readonly label: string;
  /** The system's own Paste: the page hears it as a paste event, so its keys are left alone. */
  readonly paste?: boolean;
}

const shared: readonly Shortcut[] = [
  { command: 'import-books', keys: ['o', 'O'], primary: true, label: 'O' },
  { command: 'paste-text', keys: ['v', 'V'], primary: true, label: 'V', paste: true },
  { command: 'find', keys: ['f', 'F'], primary: true, label: 'F' },
  { command: 'show-library', keys: ['1'], primary: true, label: '1' },
  { command: 'show-recent', keys: ['2'], primary: true, label: '2' },
  { command: 'show-classics', keys: ['3'], primary: true, label: '3' },
  { command: 'show-test', keys: ['4'], primary: true, label: '4' },
  { command: 'show-stats', keys: ['5'], primary: true, label: '5' },
  { command: 'text-bigger', keys: ['=', '+'], primary: true, label: '+' },
  { command: 'text-smaller', keys: ['-', '_'], primary: true, label: '−' },
  { command: 'text-reset', keys: ['0'], primary: true, label: '0' },
  { command: 'previous-page', keys: ['['], primary: true, label: '[' },
  { command: 'next-page', keys: [']'], primary: true, label: ']' },
  { command: 'restart-page', keys: ['r', 'R'], primary: true, label: 'R' },
  { command: 'show-settings', keys: [','], primary: true, label: ',' },
  { command: 'show-shortcuts', keys: ['/', '?'], primary: true, label: '/' },
  { command: 'quit', keys: ['q', 'Q'], primary: true, label: 'Q' },
];

const macOnly: readonly Shortcut[] = [
  { command: 'toggle-fullscreen', keys: ['f', 'F'], primary: true, control: true, label: 'F' },
];

// Linux desktops and Windows use F11 for full screen, so that wins over a Ctrl translation of ⌃⌘F.
const otherOnly: readonly Shortcut[] = [
  { command: 'toggle-fullscreen', keys: ['F11'], primary: false, label: 'F11' },
];

export function shortcutsFor(os: OS): readonly Shortcut[] {
  return [...shared, ...(os === 'macos' ? macOnly : otherOnly)].sort(
    (a, b) => commands.indexOf(a.command) - commands.indexOf(b.command),
  );
}

/** How a shortcut is written on each system: ⌃⌘F on a Mac, Ctrl+1 elsewhere. */
export function describeShortcut(shortcut: Shortcut, os: OS): string {
  if (os === 'macos') {
    return (
      (shortcut.control ? '⌃' : '') +
      (shortcut.shift ? '⇧' : '') +
      (shortcut.primary ? '⌘' : '') +
      shortcut.label
    );
  }
  const parts = [shortcut.primary ? 'Ctrl' : '', shortcut.shift ? 'Shift' : '', shortcut.label];
  return parts.filter(Boolean).join('+');
}

export interface KeyPress {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

export function matchShortcut(press: KeyPress, os: OS): Command | undefined {
  if (press.altKey) return undefined;
  const primaryHeld = os === 'macos' ? press.metaKey : press.ctrlKey;
  const controlHeld = os === 'macos' ? press.ctrlKey : false;
  const found = shortcutsFor(os).find(
    (s) =>
      !s.paste &&
      s.keys.includes(press.key) &&
      s.primary === primaryHeld &&
      (s.control ?? false) === controlHeld &&
      // Shift is ignored for keys whose shifted form is listed (+, ?, Q).
      (s.shift === undefined || s.shift === press.shiftKey),
  );
  return found?.command;
}

export function shortcutFor(command: Command, os: OS): Shortcut | undefined {
  return shortcutsFor(os).find((s) => s.command === command);
}
