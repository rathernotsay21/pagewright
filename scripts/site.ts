// Puts the website together from site/ and from pictures and fonts the app already has, with the
// download links of the newest release written in.
//
//   node scripts/site.ts <output folder> [<release.json>]
//
// release.json is GitHub's answer for the newest release (`gh api repos/<owner/repo>/releases/latest`).
// Without it the links point at package.json's version, which is enough to look at the page.

import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface Release {
  readonly tag_name: string;
  readonly assets: readonly {
    readonly name: string;
    readonly size: number;
    readonly browser_download_url: string;
  }[];
}

/** How the name of each system's installer ends. */
const installers = {
  mac: '_universal.dmg',
  windows: '_x64-setup.exe',
  debian: '_amd64.deb',
  fedora: '.x86_64.rpm',
} as const;

/** The shelf's covers, left to right. Alice stands in the middle, where every screen shows it. */
const covers = [
  'anne-of-green-gables',
  'tom-sawyer',
  'the-yellow-wallpaper',
  'frankenstein',
  'dracula',
  'the-secret-garden',
  'the-war-of-the-worlds',
  'treasure-island',
  'alice-in-wonderland',
  'pride-and-prejudice',
  'little-women',
  'emma',
  'a-christmas-carol',
  'romeo-and-juliet',
  'the-wizard-of-oz',
  'sherlock-holmes',
  'call-of-the-wild',
] as const;

/** Files the page shares with the app, and where they go on the site. */
const shared = {
  'docs/screenshots/stats.webp': 'stats.webp',
  'src-tauri/icons/32x32.png': 'icon-32.png',
  'src-tauri/icons/256x256.png': 'icon-256.png',
  'src/lib/ui/fonts/instrument-sans-latin-wght-normal.woff2':
    'fonts/instrument-sans-latin-wght-normal.woff2',
  'src/lib/ui/fonts/jetbrains-mono-latin-wght-normal.woff2':
    'fonts/jetbrains-mono-latin-wght-normal.woff2',
  'public/licenses/instrument-sans-OFL.txt': 'fonts/instrument-sans-OFL.txt',
  'public/licenses/jetbrains-mono-OFL.txt': 'fonts/jetbrains-mono-OFL.txt',
  'public/licenses/literata-OFL.txt': 'fonts/literata-OFL.txt',
} as const;

/**
 * The app's own typing code, which the passage on the page runs on (site/try.js). A file comes
 * after the ones it imports, so that their versions are known.
 */
const engine = [
  'src/lib/engine/match.ts',
  'src/lib/engine/page.ts',
  'src/lib/engine/session.ts',
  'src/lib/stats/format.ts',
] as const;

/** TypeScript as a browser module: without its types, and with file endings on what it imports. */
export function browserModule(source: string): string {
  return stripTypeScriptTypes(source).replace(/( from '\.\/[\w-]+)'/g, "$1.js'");
}

/**
 * Adds a version to the address of each style, script, picture and video that `text` loads from
 * the site. Browsers keep what they load from GitHub Pages for ten minutes, so without versions a
 * visitor who comes back just after an update gets the new page with the old styles.
 */
export function addVersions(text: string, versionOf: (file: string) => string): string {
  return text.replace(
    /(\s(?:src|href|poster)=| from )(["'])([\w./-]+\.(?:css|js|webp|mp4))\2/g,
    (_, before: string, quote: string, file: string) =>
      `${before}${quote}${file}?v=${versionOf(file)}${quote}`,
  );
}

/** The page's {{names}} for a release: its version, and each installer's link, file name and size. */
export function releaseValues(release: Release): Record<string, string> {
  const values: Record<string, string> = { version: release.tag_name.replace(/^v/, '') };
  for (const [system, ending] of Object.entries(installers)) {
    const asset = release.assets.find(({ name }) => name.endsWith(ending));
    if (!asset) throw new Error(`Release ${release.tag_name} has no file ending in ${ending}.`);
    values[`${system}.url`] = asset.browser_download_url;
    values[`${system}.file`] = asset.name;
    values[`${system}.size`] = `${Math.round(asset.size / 1_000_000)} MB`;
  }
  return values;
}

/** Fills in the template's {{names}}; one without a value is a mistake in the page. */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{\{([\w.]+)\}\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`The page asks for {{${name}}}, which has no value.`);
    return value;
  });
}

/** A JPEG's width and height, from its frame header. */
export function jpegSize(file: Uint8Array): { width: number; height: number } {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let at = 2;
  while (at + 9 < file.length) {
    const marker = view.getUint8(at + 1);
    // SOF0 to SOF15, without the three in that range that aren't frame headers.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    at += 2 + view.getUint16(at + 2);
  }
  throw new Error('Not a JPEG with a frame header.');
}

/** Stands in for the newest release when the page is only being looked at. */
function sampleRelease(): Release {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  const files = [
    `Pagewright_${version}_universal.dmg`,
    `Pagewright_${version}_x64-setup.exe`,
    `Pagewright_${version}_amd64.deb`,
    `Pagewright-${version}-1.x86_64.rpm`,
  ];
  const folder = `https://github.com/rathernotsay21/pagewright/releases/download/v${version}`;
  return {
    tag_name: `v${version}`,
    assets: files.map((name) => ({
      name,
      size: 16_000_000,
      browser_download_url: `${folder}/${name}`,
    })),
  };
}

function build(output: string, release: Release) {
  /** For the files named in one that sits in `folder`: a version that changes when they do. */
  const versionsIn = (folder: string) => (file: string) =>
    createHash('sha256')
      .update(readFileSync(join(output, folder, file)))
      .digest('hex')
      .slice(0, 10);

  cpSync('site', output, { recursive: true });
  mkdirSync(join(output, 'covers'), { recursive: true });
  for (const [from, to] of Object.entries(shared)) copyFileSync(from, join(output, to));

  mkdirSync(join(output, 'engine'), { recursive: true });
  for (const from of engine) {
    const to = join(output, 'engine', basename(from).replace('.ts', '.js'));
    const script = browserModule(readFileSync(from, 'utf8'));
    writeFileSync(to, addVersions(script, versionsIn('engine')));
  }
  const typing = readFileSync('site/try.js', 'utf8');
  writeFileSync(join(output, 'try.js'), addVersions(typing, versionsIn('.')));

  const shelf = covers.map((name, index) => {
    const from = `src-tauri/classics/${name}-cover.jpg`;
    copyFileSync(from, join(output, 'covers', `${name}.jpg`));
    const { width, height } = jpegSize(readFileSync(from));
    // The five in the middle are on every screen; the rest wait to see if the window is wide enough.
    const loading = Math.abs(index - (covers.length - 1) / 2) <= 2 ? 'eager' : 'lazy';
    return `<img src="covers/${name}.jpg" width="${width}" height="${height}" alt="" loading="${loading}" />`;
  });
  const page = addVersions(readFileSync('site/index.html', 'utf8'), versionsIn('.'));
  writeFileSync(
    join(output, 'index.html'),
    fill(page, { ...releaseValues(release), covers: shelf.join('\n        ') }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [output, releaseFile] = process.argv.slice(2);
  if (!output) throw new Error('Usage: node scripts/site.ts <output folder> [<release.json>]');
  build(
    output,
    releaseFile ? (JSON.parse(readFileSync(releaseFile, 'utf8')) as Release) : sampleRelease(),
  );
}
