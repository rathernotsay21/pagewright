import { describe, expect, it } from 'vitest';
import { commands } from './commands';
import { describeShortcut, matchShortcut, shortcutFor, type KeyPress } from './shortcuts';

const press = (key: string, held: Partial<Omit<KeyPress, 'key'>> = {}): KeyPress => ({
  key,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...held,
});

describe('matchShortcut on Linux', () => {
  it.each([
    [press('1', { ctrlKey: true }), 'show-library'],
    [press('4', { ctrlKey: true }), 'show-test'],
    [press('=', { ctrlKey: true }), 'text-bigger'],
    [press('+', { ctrlKey: true, shiftKey: true }), 'text-bigger'],
    [press('-', { ctrlKey: true }), 'text-smaller'],
    [press('0', { ctrlKey: true }), 'text-reset'],
    [press('F11'), 'toggle-fullscreen'],
    [press('q', { ctrlKey: true }), 'quit'],
    [press('/', { ctrlKey: true }), 'show-shortcuts'],
  ] as const)('%o runs %s', (keys, command) => {
    expect(matchShortcut(keys, 'linux')).toBe(command);
  });

  it.each([
    ['plain typing', press('1')],
    ['the Mac key', press('1', { metaKey: true })],
    ['Alt', press('1', { ctrlKey: true, altKey: true })],
  ])('ignores %s', (_case, keys) => {
    expect(matchShortcut(keys, 'linux')).toBeUndefined();
  });
});

describe('matchShortcut on a Mac', () => {
  it('uses ⌘ where Linux uses Ctrl', () => {
    expect(matchShortcut(press('2', { metaKey: true }), 'macos')).toBe('show-recent');
    expect(matchShortcut(press('2', { ctrlKey: true }), 'macos')).toBeUndefined();
  });

  it('enters full screen with ⌃⌘F', () => {
    expect(matchShortcut(press('f', { metaKey: true, ctrlKey: true }), 'macos')).toBe(
      'toggle-fullscreen',
    );
    expect(matchShortcut(press('F11'), 'macos')).toBeUndefined();
  });
});

describe('describeShortcut', () => {
  it('writes each system’s way', () => {
    const library = shortcutFor('show-library', 'macos');
    expect(library && describeShortcut(library, 'macos')).toBe('⌘1');
    const linuxLibrary = shortcutFor('show-library', 'linux');
    expect(linuxLibrary && describeShortcut(linuxLibrary, 'linux')).toBe('Ctrl+1');
    const fullscreen = shortcutFor('toggle-fullscreen', 'macos');
    expect(fullscreen && describeShortcut(fullscreen, 'macos')).toBe('⌃⌘F');
  });

  it('gives every command except About, Add library folder and Dark mode a shortcut on both systems', () => {
    for (const os of ['macos', 'linux', 'windows'] as const) {
      const missing = commands.filter((command) => shortcutFor(command, os) === undefined);
      expect(missing).toEqual(['add-library-folder', 'toggle-dark-mode', 'show-about']);
    }
  });
});

describe('library shortcuts', () => {
  it('opens books with primary+O and finds with primary+F, apart from Mac full screen', () => {
    expect(matchShortcut(press('o', { ctrlKey: true }), 'linux')).toBe('import-books');
    expect(matchShortcut(press('f', { ctrlKey: true }), 'linux')).toBe('find');
    expect(matchShortcut(press('f', { metaKey: true }), 'macos')).toBe('find');
    expect(matchShortcut(press('f', { metaKey: true, ctrlKey: true }), 'macos')).toBe(
      'toggle-fullscreen',
    );
  });
});
