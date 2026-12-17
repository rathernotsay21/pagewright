/** Decodes text: a byte-order mark wins, then valid UTF-8, else Windows-1252 (old Windows and Gutenberg files). */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Not valid UTF-8, so it is a single-byte legacy encoding; Windows-1252 is by far the commonest.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Unix line endings. */
export function normalizeLines(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}
