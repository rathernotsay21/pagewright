import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { changelogNotes, manifest, signatureProblem } from './update-files';

// Signed by `tauri signer sign` with a throwaway key; only its public key is kept.
const fixture = (name: string) => readFileSync(`tests/fixtures/updates/${name}`);
const file = fixture('update.txt');
const signature = fixture('update.txt.sig').toString('utf8');
const publicKey = fixture('fixture.key.pub').toString('utf8');
// Pagewright's release key, which didn't sign the fixture.
const releaseKey =
  'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEQ1OTY1NTkzQzM5NUY5MUUKUldRZStaWERrMVdXMVZSZjVMM3ZpUGhXSzY4TVJWZjhveHFtcDJXbGo5TW5BM2pjeW44YnMxbE8K';

describe('signatureProblem', () => {
  it('accepts a file signed with the trusted key', () => {
    expect(signatureProblem(file, signature, publicKey)).toBeUndefined();
  });

  it('names the keys when another key signed it', () => {
    expect(signatureProblem(file, signature, releaseKey)).toBe(
      'Signed with key 132F23FB1AB38748, but the app trusts key D5965593C395F91E.',
    );
  });

  it('refuses a changed file', () => {
    const changed = Buffer.from(file);
    changed[0] = 0x70;
    expect(signatureProblem(changed, signature, publicKey)).toBe(
      'The signature doesn’t match the file.',
    );
  });

  it('refuses a changed trusted comment', () => {
    const text = Buffer.from(signature, 'base64').toString('utf8');
    const forged = Buffer.from(text.replace('file:', 'file:x')).toString('base64');
    expect(signatureProblem(file, forged, publicKey)).toBe(
      'The signature’s trusted comment was changed.',
    );
  });

  it('refuses text that isn’t a key or signature', () => {
    expect(signatureProblem(file, signature, 'bm90IGEga2V5')).toBe(
      'The public key isn’t a minisign key.',
    );
    expect(signatureProblem(file, 'bm90IGEgc2lnbmF0dXJl', publicKey)).toBe(
      'The signature isn’t a minisign signature.',
    );
  });
});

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
    'Pagewright_0.6.26_x64-setup.exe': 'exe-signature',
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
    expect(made.platforms['windows-x86_64-nsis']).toEqual({
      url: `${downloads}/Pagewright_0.6.26_x64-setup.exe`,
      signature: 'exe-signature',
    });
    // No plain linux-x86_64 or windows-x86_64: an app installed some other way finds no update rather than a package.
    expect(Object.keys(made.platforms)).toHaveLength(5);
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
