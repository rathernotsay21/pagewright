import { formatOf, refused, type Format, type ImportResult } from './book';
import { importEpub } from './epub';
import { importTxt } from './txt';

/** The format from the file's first bytes, for files whose name has no useful extension. */
function sniff(bytes: Uint8Array): Format | undefined {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return 'epub';
  if (String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-') return 'pdf';
  return undefined;
}

/** Turns a file into a book, whatever its format. PDF support loads only when a PDF arrives. */
export async function readBook(bytes: Uint8Array, fileName: string): Promise<ImportResult> {
  const format = formatOf(fileName) ?? sniff(bytes);
  switch (format) {
    case 'epub':
      return importEpub(bytes, fileName);
    case 'txt':
      return importTxt(bytes, fileName);
    case 'pdf': {
      const { importPdf } = await import('./pdf');
      return importPdf(bytes, fileName);
    }
    case undefined:
      return refused({
        kind: 'unsupported',
        extension: fileName.includes('.') ? (fileName.split('.').pop() ?? '') : '',
      });
  }
}

/** A SHA-256 of the file, so importing the same file twice finds the book already on the shelf. */
export async function fingerprint(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
