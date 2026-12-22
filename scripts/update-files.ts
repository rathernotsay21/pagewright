// Checks the release's signed update files and writes latest.json, the file the app's updater
// reads from the newest GitHub release.
//
//   node scripts/update-files.ts check <folder>...
//   node scripts/update-files.ts manifest <installers folder> <version> <owner/repo> <tag>
//
// `check` proves each .sig matches its file and the public key in src-tauri/tauri.conf.json, so a
// build signed with the wrong key, or one the app couldn't verify, fails before anything is
// published. `manifest` checks the same, then prints latest.json.

import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const fromBase64 = (text: string) => Buffer.from(text.trim(), 'base64');

/** A minisign key id, as `tauri signer` prints it. */
const keyId = (bytes: Buffer) => Buffer.from(bytes).reverse().toString('hex').toUpperCase();

/**
 * Why a Tauri update signature doesn't hold for a file, or undefined when it does. `signature`
 * is the .sig file's text and `publicKey` the updater's pubkey, both as `tauri signer` writes
 * them: base64 of minisign's text format.
 */
export function signatureProblem(
  file: Uint8Array,
  signature: string,
  publicKey: string,
): string | undefined {
  // The key's second line: "Ed", the key id, then the 32-byte Ed25519 key.
  const key = fromBase64(fromBase64(publicKey).toString('utf8').split('\n')[1] ?? '');
  // The signature's: its kind, the key id, then the 64-byte signature; then the trusted comment
  // and a signature over both.
  const lines = fromBase64(signature).toString('utf8').split('\n');
  const signed = fromBase64(lines[1] ?? '');
  if (key.length !== 42) return 'The public key isn’t a minisign key.';
  if (signed.length !== 74) return 'The signature isn’t a minisign signature.';
  const signedBy = signed.subarray(2, 10);
  if (!signedBy.equals(key.subarray(2, 10))) {
    return `Signed with key ${keyId(signedBy)}, but the app trusts key ${keyId(key.subarray(2, 10))}.`;
  }
  const kind = signed.subarray(0, 2).toString('latin1');
  // "ED" signs the file's BLAKE2b-512 hash, "Ed" the file itself.
  const message =
    kind === 'ED'
      ? createHash('blake2b512').update(file).digest()
      : kind === 'Ed'
        ? Buffer.from(file)
        : undefined;
  if (!message) return `Unknown signature kind ${kind}.`;
  const trusted = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: key.subarray(10).toString('base64url') },
    format: 'jwk',
  });
  const bytes = signed.subarray(10);
  if (!verify(null, message, trusted, bytes)) return 'The signature doesn’t match the file.';
  const comment = (lines[2] ?? '').replace(/^trusted comment: /, '');
  const overall = fromBase64(lines[3] ?? '');
  if (!verify(null, Buffer.concat([bytes, Buffer.from(comment, 'utf8')]), trusted, overall))
    return 'The signature’s trusted comment was changed.';
  return undefined;
}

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
 * architectures. Linux apps installed from a .deb or .rpm, and Windows ones from the setup
 * program, look for their own kind first.
 */
const kinds = [
  { suffix: '.app.tar.gz', platforms: ['darwin-aarch64', 'darwin-x86_64'] },
  { suffix: '.deb', platforms: ['linux-x86_64-deb'] },
  { suffix: '.rpm', platforms: ['linux-x86_64-rpm'] },
  { suffix: '-setup.exe', platforms: ['windows-x86_64-nsis'] },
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

/** The updater's public key, from the app's config. */
function trustedKey(): string {
  const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')) as {
    plugins?: { updater?: { pubkey?: string } };
  };
  const key = config.plugins?.updater?.pubkey;
  if (!key) throw new Error('src-tauri/tauri.conf.json has no updater public key');
  return key;
}

/** Checks every .sig in the folders; returns each installer's name and signature. */
function signedFiles(folders: string[]): Record<string, string> {
  const key = trustedKey();
  const files: Record<string, string> = {};
  for (const folder of folders) {
    for (const name of readdirSync(folder)) {
      if (!name.endsWith('.sig')) continue;
      const installer = name.slice(0, -'.sig'.length);
      const path = join(folder, installer);
      if (!existsSync(path)) throw new Error(`${name} has no ${installer} beside it`);
      const signature = readFileSync(join(folder, name), 'utf8').trim();
      const problem = signatureProblem(readFileSync(path), signature, key);
      if (problem) throw new Error(`${installer}: ${problem}`);
      files[installer] = signature;
    }
  }
  if (Object.keys(files).length === 0) throw new Error(`No .sig files in ${folders.join(', ')}`);
  return files;
}

function main([command, ...rest]: string[]): void {
  if (command === 'check' && rest.length > 0) {
    for (const name of Object.keys(signedFiles(rest))) process.stdout.write(`Signed: ${name}\n`);
    return;
  }
  const [folder, version, repository, tag] = rest;
  if (command === 'manifest' && folder && version && repository && tag) {
    const result = manifest({
      version,
      notes: changelogNotes(readFileSync('CHANGELOG.md', 'utf8'), version),
      pubDate: new Date().toISOString(),
      downloads: `https://github.com/${repository}/releases/download/${tag}`,
      files: signedFiles([folder]),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  throw new Error(
    'Usage: update-files.ts check <folder>... | manifest <folder> <version> <owner/repo> <tag>',
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
