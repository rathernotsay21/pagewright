import { formatOf, refused, type Format, type ImportResult } from './book';
import { importEpub } from './epub';
import { importMobi } from './mobi';
import { isMobi } from './mobi-file';
import { importTxt } from './txt';

/** The format from the file's first bytes, for files whose name has no useful extension. */
function sniff(bytes: Uint8Array): Format | undefined {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return 'epub';
  if (String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-') return 'pdf';
  return isMobi(bytes) ? 'mobi' : undefined;
}

/** Turns a file into a book, whatever its format. PDF support loads only when a PDF arrives. */
export async function readBook(bytes: Uint8Array, fileName: string): Promise<ImportResult> {
  const format = formatOf(fileName) ?? sniff(bytes);
  switch (format) {
    case 'epub':
      return importEpub(bytes, fileName);
    case 'mobi':
      return importMobi(bytes, fileName);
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
