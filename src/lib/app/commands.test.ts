import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { commands, isCommand } from './commands';

describe('commands', () => {
  it('accepts only known ids', () => {
    expect(isCommand('show-library')).toBe(true);
    expect(isCommand('delete-everything')).toBe(false);
    expect(isCommand(4)).toBe(false);
  });

  // The macOS menu lives in Rust; a renamed id there would silently stop working.
  it('matches the ids the macOS menu sends', () => {
    const rust = readFileSync(new URL('../../../src-tauri/src/menu.rs', import.meta.url), 'utf8');
    const list = rust.slice(rust.indexOf('const COMMANDS'), rust.indexOf('];'));
    const ids = [...list.matchAll(/"([a-z-]+)"/g)].map((match) => match[1]);
    expect(ids).toEqual([...commands]);
  });
});
