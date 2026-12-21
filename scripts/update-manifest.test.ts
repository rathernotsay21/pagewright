import { describe, expect, it } from 'vitest';
import { changelogNotes, manifest } from './update-manifest';

const changelog = `# Changelog

## 0.6.26 (2026-12-28)

- Faster stats.
- Fixed Ctrl+F.

## 0.6.25 (2026-12-21)

- Updates.
`;

describe('changelogNotes', () => {
  it('takes the entry for the version, without its heading', () => {
    expect(changelogNotes(changelog, '0.6.26')).toBe('- Faster stats.\n- Fixed Ctrl+F.');
    expect(changelogNotes(changelog, '0.6.25')).toBe('- Updates.');
  });

  it('refuses a version the changelog lacks', () => {
    expect(() => changelogNotes(changelog, '0.7.0')).toThrow(/no entry for 0.7.0/);
  });
});

describe('manifest', () => {
  const downloads = 'https://github.com/o/r/releases/download/v0.6.26';
  const files = {
    'Pagewright_0.6.26_universal.app.tar.gz': 'mac-signature',
    'Pagewright_0.6.26_amd64.deb': 'deb-signature',
    'Pagewright-0.6.26-1.x86_64.rpm': 'rpm-signature',
  };

  it('points each platform at its signed installer', () => {
    const made = manifest({ version: '0.6.26', notes: '- x', pubDate: 'now', downloads, files });
    expect(made.version).toBe('0.6.26');
    expect(made.platforms['darwin-aarch64']).toEqual({
      url: `${downloads}/Pagewright_0.6.26_universal.app.tar.gz`,
      signature: 'mac-signature',
    });
    expect(made.platforms['darwin-x86_64']).toEqual(made.platforms['darwin-aarch64']);
    expect(made.platforms['linux-x86_64-deb']?.signature).toBe('deb-signature');
    expect(made.platforms['linux-x86_64-rpm']?.url).toBe(
      `${downloads}/Pagewright-0.6.26-1.x86_64.rpm`,
    );
    // No plain linux-x86_64: an app installed some other way finds no update rather than a package.
    expect(Object.keys(made.platforms)).toHaveLength(4);
  });

  it('refuses to leave out an installer', () => {
    const rest = Object.fromEntries(
      Object.entries(files).filter(([name]) => !name.endsWith('.rpm')),
    );
    expect(() =>
      manifest({ version: '0.6.26', notes: '', pubDate: 'now', downloads, files: rest }),
    ).toThrow(/No signed \.rpm/);
  });
});
