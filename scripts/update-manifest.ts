// Writes latest.json, the file the app's updater reads from the newest GitHub release.
// Usage: node scripts/update-manifest.ts <installers folder> <version> <owner/repo> <tag>
// Each installer the updater can install needs its .sig file beside it, made by the Tauri build
// with the release signing key.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The CHANGELOG entry for a version, as its list lines without the heading. */
export function changelogNotes(changelog: string, version: string): string {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`## ${version} `));
  if (start === -1) throw new Error(`CHANGELOG.md has no entry for ${version}`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join('\n')
    .trim();
}

/**
 * Which updater platform each installer serves. The universal Mac app runs on both
 * architectures. Linux apps installed from a .deb or .rpm look for their own kind first.
 */
const kinds = [
  { suffix: '.app.tar.gz', platforms: ['darwin-aarch64', 'darwin-x86_64'] },
  { suffix: '.deb', platforms: ['linux-x86_64-deb'] },
  { suffix: '.rpm', platforms: ['linux-x86_64-rpm'] },
];

interface Platform {
  url: string;
  signature: string;
}

export interface Manifest {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, Platform>;
}

/** `files` maps each installer's name to its signature, the text of its .sig file. */
export function manifest({
  version,
  notes,
  pubDate,
  downloads,
  files,
}: {
  version: string;
  notes: string;
  pubDate: string;
  downloads: string;
  files: Record<string, string>;
}): Manifest {
  const platforms: Record<string, Platform> = {};
  for (const { suffix, platforms: names } of kinds) {
    const name = Object.keys(files).find((file) => file.endsWith(suffix));
    const signature = name === undefined ? undefined : files[name];
    if (name === undefined || signature === undefined) {
      throw new Error(`No signed ${suffix} among the installers`);
    }
    for (const platform of names) {
      platforms[platform] = { url: `${downloads}/${name}`, signature };
    }
  }
  return { version, notes, pub_date: pubDate, platforms };
}

function main([folder, version, repository, tag]: string[]): void {
  if (!folder || !version || !repository || !tag) {
    throw new Error('Usage: update-manifest.ts <installers folder> <version> <owner/repo> <tag>');
  }
  const files: Record<string, string> = {};
  for (const name of readdirSync(folder)) {
    if (!name.endsWith('.sig')) continue;
    const installer = name.slice(0, -'.sig'.length);
    files[installer] = readFileSync(join(folder, name), 'utf8').trim();
  }
  const result = manifest({
    version,
    notes: changelogNotes(readFileSync('CHANGELOG.md', 'utf8'), version),
    pubDate: new Date().toISOString(),
    downloads: `https://github.com/${repository}/releases/download/${tag}`,
    files,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
