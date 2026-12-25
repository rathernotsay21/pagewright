/**
 * Reads the container of a Kindle book: MOBI (Mobipocket, format 6) and AZW3 (format 8, "KF8").
 * Both are Palm databases: a list of records, the first of which describes the book. The text is
 * compressed in records of 4 KB, and indexes in further records say where chapters start.
 *
 * Amazon never published the formats. This follows what MobileRead's wiki, KindleUnpack and
 * foliate-js (see CREDITS.md) worked out.
 */

/** No record: how the header says that a part is missing. */
const none = 0xffffffff;

export class DamagedMobi extends Error {}

const damaged = (detail: string): never => {
  throw new DamagedMobi(detail);
};

/** Big-endian numbers in a record. Reading past its end means the file is damaged. */
class Numbers {
  readonly #view: DataView;
  constructor(readonly bytes: Uint8Array) {
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  #at(offset: number, size: number): number {
    return offset + size <= this.bytes.length ? offset : damaged('record-too-short');
  }
  u8(offset: number): number {
    return this.#view.getUint8(this.#at(offset, 1));
  }
  u16(offset: number): number {
    return this.#view.getUint16(this.#at(offset, 2));
  }
  u32(offset: number): number {
    return this.#view.getUint32(this.#at(offset, 4));
  }
  starts(text: string, offset = 0): boolean {
    return latin(this.bytes.subarray(offset, offset + text.length)) === text;
  }
}

/** One character per byte, so an index into the text is an index into the bytes. */
export function latin(bytes: Uint8Array): string {
  return new TextDecoder('windows-1252').decode(bytes);
}

/** A growing run of bytes, for text whose length isn't known until it's unpacked. */
class Bytes {
  #bytes = new Uint8Array(1 << 16);
  length = 0;

  #reserve(more: number) {
    if (this.length + more <= this.#bytes.length) return;
    const bigger = new Uint8Array(Math.max(this.#bytes.length * 2, this.length + more));
    bigger.set(this.#bytes.subarray(0, this.length));
    this.#bytes = bigger;
  }
  push(byte: number) {
    this.#reserve(1);
    this.#bytes[this.length] = byte;
    this.length += 1;
  }
  append(bytes: Uint8Array) {
    this.#reserve(bytes.length);
    this.#bytes.set(bytes, this.length);
    this.length += bytes.length;
  }
  /** Repeats bytes already written; the copy may overlap what it writes. */
  repeat(distance: number, count: number) {
    this.#reserve(count);
    for (let i = 0; i < count; i += 1) {
      this.#bytes[this.length] = this.#bytes[this.length - distance] ?? 0;
      this.length += 1;
    }
  }
  take(): Uint8Array {
    return this.#bytes.slice(0, this.length);
  }
}

/** A Palm database's records. */
class Records {
  readonly #bytes: Uint8Array;
  readonly #starts: number[];

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
    const numbers = new Numbers(bytes);
    this.#starts = Array.from({ length: numbers.u16(76) }, (_, i) => numbers.u32(78 + i * 8));
  }
  get(index: number): Uint8Array {
    const start = this.#starts[index];
    if (start === undefined || start >= this.#bytes.length) return damaged('record-missing');
    return this.#bytes.subarray(start, this.#starts[index + 1]);
  }
}

interface Header {
  /** The record this header is in; the records it names count from here. */
  readonly base: number;
  readonly compression: number;
  readonly encrypted: boolean;
  readonly textRecords: number;
  readonly version: number;
  readonly encoding: string;
  readonly fullName: string;
  readonly locale: number;
  readonly firstResource: number;
  readonly huffman: number;
  readonly huffmanRecords: number;
  readonly trailers: number;
  readonly contents: number;
  readonly fragments: number;
  readonly skeletons: number;
  readonly guide: number;
  readonly extra: ReadonlyMap<number, readonly Uint8Array[]>;
}

function readHeader(records: Records, base: number): Header {
  const record = new Numbers(records.get(base));
  if (!record.starts('MOBI', 16)) damaged('no-header');
  const end = 16 + record.u32(20);
  // Older headers are shorter: what they leave out isn't in the book.
  const field = (offset: number, missing = none) =>
    offset + 4 <= end ? record.u32(offset) : missing;
  const version = field(36, 0);
  const kf8 = version >= 8;
  const nameAt = field(84, 0);
  const encoding = field(28) === 65001 ? 'utf-8' : 'windows-1252';
  return {
    base,
    compression: record.u16(0),
    encrypted: record.u16(12) !== 0,
    textRecords: record.u16(8),
    version,
    encoding,
    fullName: new TextDecoder(encoding).decode(
      record.bytes.subarray(nameAt, nameAt + field(88, 0)),
    ),
    locale: field(92, 0),
    firstResource: field(108),
    huffman: field(112, 0),
    huffmanRecords: field(116, 0),
    trailers: field(240, 0),
    contents: field(244),
    fragments: kf8 ? field(248) : none,
    skeletons: kf8 ? field(252) : none,
    guide: kf8 ? field(260) : none,
    extra: field(128, 0) & 0x40 ? readExtra(record, end) : new Map(),
  };
}

/** The "EXTH" list after the header: title, authors, cover and so on, by number. */
function readExtra(record: Numbers, start: number): Map<number, Uint8Array[]> {
  const found = new Map<number, Uint8Array[]>();
  if (!record.starts('EXTH', start)) return found;
  let at = start + 12;
  for (let left = record.u32(start + 8); left > 0; left -= 1) {
    const type = record.u32(at);
    const length = record.u32(at + 4);
    if (length < 8) damaged('bad-metadata');
    found.set(type, [...(found.get(type) ?? []), record.bytes.subarray(at + 8, at + length)]);
    at += length;
  }
  return found;
}

/** A number in 7-bit groups; the last one has its top bit set. */
function variable(record: Numbers, at: number): { value: number; length: number } {
  let value = 0;
  for (let length = 1; length <= 4; length += 1) {
    const byte = record.u8(at + length - 1);
    value = (value << 7) | (byte & 0x7f);
    if (byte & 0x80) return { value, length };
  }
  return { value, length: 4 };
}

const bitsSet = (value: number) => {
  let count = 0;
  for (let left = value; left; left &= left - 1) count += 1;
  return count;
};

/** Text records can end with bytes for the reader's own use, each run closed by its length. */
function withoutTrailers(record: Uint8Array, trailers: number): Uint8Array {
  let end = record.length;
  for (let left = bitsSet((trailers & 0xffff) >>> 1); left > 0; left -= 1) {
    let size = 0;
    for (const byte of record.subarray(Math.max(0, end - 4), end)) {
      if (byte & 0x80) size = 0;
      size = (size << 7) | (byte & 0x7f);
    }
    end -= size;
  }
  // The rest of a letter cut in two by the end of the record, which the next one repeats.
  if (trailers & 1) end -= ((record[end - 1] ?? 0) & 3) + 1;
  return record.subarray(0, Math.max(0, end));
}

/** PalmDOC compression: single letters, a space with a letter, and repeats of what came before. */
function unpackPalmDoc(record: Uint8Array, out: Bytes) {
  const start = out.length;
  let at = 0;
  while (at < record.length) {
    const byte = record[at] ?? 0;
    at += 1;
    if (byte >= 1 && byte <= 8) {
      out.append(record.subarray(at, at + byte));
      at += byte;
    } else if (byte < 0x80) {
      out.push(byte);
    } else if (byte < 0xc0) {
      const pair = (byte << 8) | (record[at] ?? 0);
      at += 1;
      const distance = (pair & 0x3fff) >> 3;
      if (!distance || distance > out.length - start) damaged('bad-text');
      out.repeat(distance, (pair & 7) + 3);
    } else {
      out.push(0x20);
      out.push(byte ^ 0x80);
    }
  }
}

/** Text records unpack to 4 KB; far beyond that, the file is broken or made to fill the memory. */
const largestRecord = 1 << 20;
/** The longest books are a few million letters. */
const largestText = 1 << 28;

/** Huffman compression ("HUFF/CDIC"): codes for phrases, which can be made of codes themselves. */
function huffman(records: Records, header: Header): (record: Uint8Array, out: Bytes) => void {
  const table = new Numbers(records.get(header.base + header.huffman));
  if (!table.starts('HUFF')) damaged('bad-huffman');
  const short = table.u32(8);
  const long = table.u32(12);
  // By a code's first eight bits: its length, whether that settles it, and its length's last code.
  const byStart = Array.from({ length: 256 }, (_, i) => {
    const entry = table.u32(short + i * 4);
    return { length: entry & 0x1f, settled: (entry & 0x80) !== 0, last: entry >>> 8 };
  });
  const byLength = Array.from({ length: 33 }, (_, length) =>
    length
      ? { first: table.u32(long + (length - 1) * 8), last: table.u32(long + (length - 1) * 8 + 4) }
      : { first: 0, last: 0 },
  );

  const phrases: { bytes: Uint8Array; plain: boolean }[] = [];
  for (let i = 1; i < header.huffmanRecords; i += 1) {
    const record = new Numbers(records.get(header.base + header.huffman + i));
    if (!record.starts('CDIC')) damaged('bad-huffman');
    const count = Math.min(2 ** record.u32(12), record.u32(8) - phrases.length);
    for (let n = 0; n < count; n += 1) {
      const at = 16 + record.u16(16 + n * 2);
      const size = record.u16(at);
      phrases.push({
        bytes: record.bytes.subarray(at + 2, at + 2 + (size & 0x7fff)),
        plain: (size & 0x8000) !== 0,
      });
    }
  }

  const unpack = (packed: Uint8Array, out: Bytes, depth: number) => {
    if (depth > 32) damaged('bad-huffman');
    const start = out.length;
    const bits = packed.length * 8;
    for (let at = 0; at < bits;) {
      const byte = at >>> 3;
      const shift = at & 7;
      const next = (i: number) => packed[byte + i] ?? 0;
      const window =
        (((next(0) << 24) | (next(1) << 16) | (next(2) << 8) | next(3)) << shift) |
        (next(4) >> (8 - shift));
      const code = (length: number) => window >>> (32 - length);
      const entry = byStart[code(8)];
      let length = entry?.length ?? 0;
      let last = entry?.last ?? 0;
      if (!length) damaged('bad-huffman');
      if (!entry?.settled) {
        while (length < 32 && code(length) < (byLength[length]?.first ?? 0)) length += 1;
        last = byLength[length]?.last ?? 0;
      }
      at += length;
      // Fewer bits left than the code needs: the padding of the last byte.
      if (at > bits) break;
      const index = last - code(length);
      const phrase = phrases[index] ?? damaged('bad-huffman');
      if (!phrase.plain) {
        const inner = new Bytes();
        unpack(phrase.bytes, inner, depth + 1);
        phrase.bytes = inner.take();
        phrase.plain = true;
      }
      out.append(phrase.bytes);
      if (out.length - start > largestRecord) damaged('bad-huffman');
    }
  };
  return (record, out) => {
    unpack(record, out, 0);
  };
}

function readText(records: Records, header: Header): Uint8Array {
  const out = new Bytes();
  const unpack =
    header.compression === 1
      ? (record: Uint8Array) => {
          out.append(record);
        }
      : header.compression === 2
        ? unpackPalmDoc
        : header.compression === 17480
          ? huffman(records, header)
          : damaged('unknown-compression');
  for (let i = 1; i <= header.textRecords; i += 1) {
    unpack(withoutTrailers(records.get(header.base + i), header.trailers), out);
    if (out.length > largestText) damaged('too-much-text');
  }
  return out.take();
}

interface IndexEntry {
  readonly name: string;
  readonly tags: ReadonlyMap<number, readonly number[]>;
}

interface Index {
  readonly entries: readonly IndexEntry[];
  /** The strings its entries name by number, such as chapter titles. */
  readonly label: (id: number | undefined) => string;
}

const noIndex: Index = { entries: [], label: () => '' };

/** An "INDX" index: a record that says which tags its entries have, the entries, then strings. */
function readIndex(records: Records, header: Header, number: number): Index {
  if (number === none || number === 0) return noIndex;
  const first = header.base + number;
  const main = new Numbers(records.get(first));
  if (!main.starts('INDX')) damaged('bad-index');
  const entryRecords = main.u32(24);
  const stringRecords = main.u32(52);

  const tagx = main.u32(4);
  if (!main.starts('TAGX', tagx)) damaged('bad-index');
  const controlBytes = main.u32(tagx + 8);
  const shapes = Array.from({ length: Math.min(255, (main.u32(tagx + 4) - 12) >>> 2) }, (_, i) => ({
    tag: main.u8(tagx + 12 + i * 4),
    perValue: main.u8(tagx + 13 + i * 4),
    mask: main.u8(tagx + 14 + i * 4),
    last: main.u8(tagx + 15 + i * 4) !== 0,
  }));

  const entries: IndexEntry[] = [];
  for (let r = 1; r <= entryRecords; r += 1) {
    const record = new Numbers(records.get(first + r));
    if (!record.starts('INDX')) damaged('bad-index');
    const offsets = record.u32(20) + 4;
    const count = record.u32(24);
    for (let i = 0; i < count; i += 1) {
      const at = record.u16(offsets + i * 2);
      const nameEnd = at + 1 + record.u8(at);
      entries.push({
        name: latin(record.bytes.subarray(at + 1, nameEnd)),
        tags: readTags(record, nameEnd, controlBytes, shapes),
      });
    }
  }

  const decoder = new TextDecoder(header.encoding);
  return {
    entries,
    label: (id) => {
      if (id === undefined || id >>> 16 >= stringRecords) return '';
      const record = new Numbers(records.get(first + entryRecords + 1 + (id >>> 16)));
      const at = id & 0xffff;
      const { value, length } = variable(record, at);
      return decoder.decode(record.bytes.subarray(at + length, at + length + value));
    },
  };
}

function readTags(
  record: Numbers,
  start: number,
  controlBytes: number,
  shapes: readonly { tag: number; perValue: number; mask: number; last: boolean }[],
): Map<number, number[]> {
  // First how many values each tag has (or how many bytes they fill), then the values.
  let control = start;
  let at = start + controlBytes;
  const next = () => {
    const { value, length } = variable(record, at);
    at += length;
    return value;
  };
  const sizes: { tag: number; count: number; bytes: number }[] = [];
  for (const { tag, perValue, mask, last } of shapes) {
    if (last) {
      control += 1;
      continue;
    }
    const value = record.u8(control) & mask;
    if (!value) continue;
    if (value === mask && bitsSet(mask) > 1) sizes.push({ tag, count: 0, bytes: next() });
    else sizes.push({ tag, count: (value / (mask & -mask)) * perValue, bytes: 0 });
  }
  const tags = new Map<number, number[]>();
  for (const { tag, count, bytes } of sizes) {
    const values: number[] = [];
    const end = at + bytes;
    while (bytes ? at < end : values.length < count) values.push(next());
    tags.set(tag, values);
  }
  return tags;
}

/** A stretch of the book's text, as HTML. Places in the book count bytes from the first one's start. */
export interface MobiPart {
  readonly start: number;
  readonly html: Uint8Array;
}

export interface MobiChapter {
  readonly title: string;
  readonly place: number;
}

export interface MobiFile {
  readonly title: string;
  readonly authors: readonly string[];
  readonly description: string;
  readonly language: string;
  readonly cover: Uint8Array | undefined;
  readonly encoding: string;
  readonly parts: readonly MobiPart[];
  /** The list of chapters kept beside the text, if the book has one. */
  readonly chapters: readonly MobiChapter[];
  /** Where the page of contents starts, if the book says. */
  readonly contentsPage: number | undefined;
  /** Where a link inside the book leads, from its element's attributes. */
  readonly target: (attributes: Readonly<Record<string, string>>) => number | undefined;
}

/** Page breaks are the only divisions the older format has. */
function splitAtPageBreaks(text: Uint8Array): MobiPart[] {
  const breaks = [...latin(text).matchAll(/<mbp:pagebreak/gi)].map((match) => match.index);
  const starts = [0, ...breaks.filter((at) => at > 0)];
  return starts.map((start, i) => ({ start, html: text.subarray(start, starts[i + 1]) }));
}

/** The place a "filepos" gives, unless the tool that made the book never filled it in. */
function placeOf(digits: string | undefined): number | undefined {
  return digits !== undefined && /^\d+$/.test(digits) ? Number(digits) : undefined;
}

/** The older format names its page of contents in the first lines of the text. */
function namedContents(text: Uint8Array): number | undefined {
  const references = latin(text.subarray(0, 1 << 14)).match(/<reference\b[^>]*>/gi) ?? [];
  const contents = references.find((reference) => /\btype=["']?toc\b/i.test(reference));
  return placeOf(/\bfilepos=["']?(\w+)/i.exec(contents ?? '')?.[1]);
}

/**
 * The newer format keeps each file of the book as a skeleton (its outer tags) followed by the
 * fragments that go inside it.
 */
function assembleFiles(
  text: Uint8Array,
  skeletons: Index,
  fragments: readonly { readonly place: number; readonly length: number }[],
): MobiPart[] {
  let next = 0;
  return skeletons.entries.map(({ tags }) => {
    const [count = 0] = tags.get(1) ?? [];
    const [start = 0, length = 0] = tags.get(6) ?? [];
    let at = start + length;
    let html = text.subarray(start, at);
    let pieces: Uint8Array[] = [];
    // Fragments nearly always follow one another, so they are joined only when one doesn't.
    let filled = 0;
    let rest = html;
    const join = () => {
      const joined = new Bytes();
      for (const piece of [...pieces, rest]) joined.append(piece);
      return joined.take();
    };
    for (const fragment of fragments.slice(next, next + count)) {
      const inside = fragment.place - start;
      if (inside !== filled || !pieces.length) {
        html = join();
        pieces = [html.subarray(0, inside)];
        rest = html.subarray(inside);
      }
      pieces.push(text.subarray(at, at + fragment.length));
      filled = inside + fragment.length;
      at += fragment.length;
    }
    next += count;
    return { start, html: join() };
  });
}

/** Windows' language numbers, whose low byte is the language. */
const languages: Readonly<Record<number, string>> = {
  1: 'ar',
  2: 'bg',
  3: 'ca',
  4: 'zh',
  5: 'cs',
  6: 'da',
  7: 'de',
  8: 'el',
  9: 'en',
  10: 'es',
  11: 'fi',
  12: 'fr',
  13: 'he',
  14: 'hu',
  15: 'is',
  16: 'it',
  17: 'ja',
  18: 'ko',
  19: 'nl',
  20: 'no',
  21: 'pl',
  22: 'pt',
  24: 'ro',
  25: 'ru',
  27: 'sk',
  29: 'sv',
  30: 'th',
  31: 'tr',
  33: 'id',
  34: 'uk',
  42: 'vi',
};

export type MobiProblem = 'drm' | 'kindle-only';

/** What the file is, if it isn't a MOBI or AZW3 that can be read. */
function otherKindle(bytes: Uint8Array): MobiProblem | undefined {
  const start = latin(bytes.subarray(0, 8));
  // Amazon's current format, KFX, locked and not; and Topaz, from its first Kindles.
  if (start === 'êDRMIONî') return 'drm';
  return start.startsWith('CONT') || start.startsWith('TPZ') ? 'kindle-only' : undefined;
}

export const isMobi = (bytes: Uint8Array) => latin(bytes.subarray(60, 68)) === 'BOOKMOBI';

/** Throws `DamagedMobi` when the file isn't what it says it is. */
export function openMobi(bytes: Uint8Array): MobiFile | MobiProblem {
  const other = otherKindle(bytes);
  if (other) return other;
  if (!isMobi(bytes)) return damaged('not-mobi');
  const records = new Records(bytes);
  const first = readHeader(records, 0);
  if (first.encrypted) return 'drm';

  const number = (from: Header, type: number) => {
    const value = from.extra.get(type)?.[0];
    return value?.length === 4 ? new Numbers(value).u32(0) : none;
  };
  // Many files hold the book twice, in the older format and then the newer one, which keeps more.
  let header = first;
  const second = number(first, 121);
  if (first.version < 8 && second !== none) {
    try {
      header = readHeader(records, second);
      if (header.encrypted) return 'drm';
    } catch {
      header = first;
    }
  }

  const texts = (type: number) => {
    const values = header.extra.get(type) ?? first.extra.get(type) ?? [];
    return values.map((value) => new TextDecoder(header.encoding).decode(value));
  };
  const text = readText(records, header);
  const contents = readIndex(records, header, header.contents);
  const skeletons = readIndex(records, header, header.skeletons);
  const newer = skeletons.entries.length > 0;
  const fragments = (newer ? readIndex(records, header, header.fragments).entries : []).map(
    ({ name, tags }) => ({ place: Number(name), length: tags.get(6)?.[1] ?? 0 }),
  );
  /** Places are given as a fragment's number and an offset into it. */
  const placeIn = ([fragment = none, offset = 0]: readonly number[] = []) => {
    const found = fragments[fragment];
    return found && found.place + offset;
  };
  const guide = readIndex(records, header, header.guide);
  const contentsPage = guide.entries.find((entry) => entry.name === 'toc');

  const coverNumber = number(header, 201);
  let cover: Uint8Array | undefined;
  try {
    // Pictures sit once in the file, where its first header says.
    if (coverNumber !== none) cover = records.get(first.firstResource + coverNumber).slice();
  } catch {
    cover = undefined;
  }

  return {
    title: texts(503)[0] ?? header.fullName,
    authors: texts(100),
    description: texts(103)[0] ?? '',
    language: texts(524)[0] ?? languages[header.locale & 0xff] ?? '',
    cover,
    encoding: header.encoding,
    parts: newer ? assembleFiles(text, skeletons, fragments) : splitAtPageBreaks(text),
    chapters: contents.entries.flatMap(({ tags }) => {
      const place = newer ? placeIn(tags.get(6)) : tags.get(1)?.[0];
      return place === undefined ? [] : [{ title: contents.label(tags.get(3)?.[0]), place }];
    }),
    contentsPage: newer ? placeIn(contentsPage?.tags.get(6)) : namedContents(text),
    target: (attributes) => {
      if (attributes['filepos'] !== undefined) return placeOf(attributes['filepos']);
      const [, fragment, offset] =
        /^kindle:pos:fid:([0-9A-V]+):off:([0-9A-V]+)/i.exec(attributes['href'] ?? '') ?? [];
      return fragment && offset
        ? placeIn([Number.parseInt(fragment, 32), Number.parseInt(offset, 32)])
        : undefined;
    },
  };
}
