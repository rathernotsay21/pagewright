import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addVersions, browserModule, fill, jpegSize, releaseValues, type Release } from './site';

const asset = (name: string, size = 16_043_126) => ({
  name,
  size,
  browser_download_url: `https://example.com/v1.2.3/${name}`,
});
// In the order GitHub lists them, with the update files that aren't for people.
const release: Release = {
  tag_name: 'v1.2.3',
  assets: [
    asset('latest.json', 3611),
    asset('Pagewright-1.2.3-1.x86_64.rpm'),
    asset('Pagewright_1.2.3_amd64.deb'),
    asset('Pagewright_1.2.3_universal.app.tar.gz'),
    asset('Pagewright_1.2.3_universal.dmg', 20_838_912),
    asset('Pagewright_1.2.3_x64-setup.exe', 16_559_449),
  ],
};

describe('releaseValues', () => {
  it('finds each system’s installer', () => {
    expect(releaseValues(release)).toEqual({
      version: '1.2.3',
      'mac.url': 'https://example.com/v1.2.3/Pagewright_1.2.3_universal.dmg',
      'mac.file': 'Pagewright_1.2.3_universal.dmg',
      'mac.size': '21 MB',
      'windows.url': 'https://example.com/v1.2.3/Pagewright_1.2.3_x64-setup.exe',
      'windows.file': 'Pagewright_1.2.3_x64-setup.exe',
      'windows.size': '17 MB',
      'debian.url': 'https://example.com/v1.2.3/Pagewright_1.2.3_amd64.deb',
      'debian.file': 'Pagewright_1.2.3_amd64.deb',
      'debian.size': '16 MB',
      'fedora.url': 'https://example.com/v1.2.3/Pagewright-1.2.3-1.x86_64.rpm',
      'fedora.file': 'Pagewright-1.2.3-1.x86_64.rpm',
      'fedora.size': '16 MB',
    });
  });

  it('refuses a release without one of them', () => {
    const assets = release.assets.filter(({ name }) => !name.endsWith('.dmg'));
    expect(() => releaseValues({ ...release, assets })).toThrow(
      'Release v1.2.3 has no file ending in _universal.dmg.',
    );
  });
});

describe('fill', () => {
  it('writes the values in', () => {
    expect(fill('<a href="{{mac.url}}">{{version}}</a>', { 'mac.url': 'x', version: '1' })).toBe(
      '<a href="x">1</a>',
    );
  });

  it('refuses a name it doesn’t know', () => {
    expect(() => fill('{{mac.link}}', {})).toThrow('{{mac.link}}');
  });
});

it('makes the app’s TypeScript a browser module', () => {
  const source = "import { a, type B } from './a';\nexport const b: B = a;\n";
  expect(browserModule(source).replace(/ +/g, ' ')).toBe(
    "import { a, } from './a.js';\nexport const b = a;\n",
  );
});

it('gives the site’s own files a version, and leaves other addresses alone', () => {
  const versions: Record<string, string> = { 'style.css': 'a1', './engine/page.js': 'b2' };
  const text = [
    '<link rel="stylesheet" href="style.css" />',
    "import { buildPage } from './engine/page.js';",
    '<a href="https://example.com/style.css">',
    '<a href="#download">',
  ].join('\n');
  expect(addVersions(text, (file) => versions[file] ?? 'unknown')).toBe(
    [
      '<link rel="stylesheet" href="style.css?v=a1" />',
      "import { buildPage } from './engine/page.js?v=b2';",
      '<a href="https://example.com/style.css">',
      '<a href="#download">',
    ].join('\n'),
  );
});

it('reads a JPEG’s size', () => {
  expect(jpegSize(readFileSync('src-tauri/classics/alice-in-wonderland-cover.jpg'))).toEqual({
    width: 360,
    height: 497,
  });
});
