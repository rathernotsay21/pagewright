/** Test-only: makes MOBI files for the cases no tool at hand still writes. */

export interface MobiRecipe {
  /** The text. "[#name]" marks a place, and "[@name]" becomes its position. */
  readonly html: string;
  readonly encoding?: 'utf-8' | 'windows-1252';
  readonly compression?: 'none' | 'huffman';
  readonly encryption?: number;
  readonly title?: string;
  /** Metadata by number: 100 is an author, 103 the description, 524 the language. */
  readonly extra?: readonly (readonly [number, string])[];
  /** 0 for a header as short as the first Mobipocket books had. */
  readonly headerLength?: number;
}

const u16 = (value: number) => [(value >>> 8) & 255, value & 255];
const u32 = (value: number) => [...u16(value >>> 16), ...u16(value)];
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

const windows1252 = new Map(
  Array.from({ length: 256 }, (_, byte) => [
    new TextDecoder('windows-1252').decode(new Uint8Array([byte])),
    byte,
  ]),
);

function encode(text: string, encoding: string): number[] {
  return encoding === 'utf-8'
    ? [...new TextEncoder().encode(text)]
    : Array.from(text, (char) => windows1252.get(char) ?? 63);
}

/** Fills in the places. A position is ten digits, whatever it is. */
function place(html: string, encoding: string): number[] {
  const pieces = html.split(/(\[[#@]\w+\])/);
  const places = new Map<string, number>();
  let at = 0;
  for (const piece of pieces) {
    if (piece.startsWith('[#')) places.set(piece.slice(2, -1), at);
    else at += piece.startsWith('[@') ? 10 : encode(piece, encoding).length;
  }
  return pieces.flatMap((piece) => {
    if (piece.startsWith('[#')) return [];
    const target = piece.startsWith('[@') ? places.get(piece.slice(2, -1)) : undefined;
    return encode(target === undefined ? piece : String(target).padStart(10, '0'), encoding);
  });
}

/**
 * Huffman records for the text: 64 phrases with 7-bit codes, the rest with 10-bit ones. Phrase 0
 * is " the ", itself written in codes, as Amazon's own tool nests them.
 */
function huffman(text: readonly number[]): {
  tables: number[][];
  pack: (part: number[]) => number[];
} {
  const codeOf = (index: number) =>
    index < 64 ? { code: 127 - index, length: 7 } : { code: 575 - index, length: 10 };
  const write = (indexes: readonly number[]) => {
    const bits = indexes
      .map(codeOf)
      .map(({ code, length }) => code.toString(2).padStart(length, '0'))
      .join('');
    return (bits.match(/.{1,8}/g) ?? []).map((byte) => Number.parseInt(byte.padEnd(8, '0'), 2));
  };
  const counts = new Map<number, number>();
  for (const byte of text) counts.set(byte, (counts.get(byte) ?? 0) + 1);
  const letters = [...counts].sort((a, b) => b[1] - a[1]).map(([byte]) => byte);
  const the = ascii(' the ');
  const single = (byte: number) => letters.indexOf(byte) + 1;

  const phrases = [
    { bytes: text.join().includes(the.join()) ? write(the.map(single)) : [], plain: false },
    ...letters.map((byte) => ({ bytes: [byte], plain: true })),
  ];
  const offsets: number[] = [];
  const data: number[] = [];
  for (const { bytes, plain } of phrases) {
    offsets.push(...u16(phrases.length * 2 + data.length));
    data.push(...u16(bytes.length | (plain ? 0x8000 : 0)), ...bytes);
  }
  const cdic = [
    ...ascii('CDIC'),
    ...u32(16),
    ...u32(phrases.length),
    ...u32(10),
    ...offsets,
    ...data,
  ];

  const byStart = Array.from({ length: 256 }, (_, start) =>
    u32(start >= 128 ? (127 << 8) | 0x80 | 7 : 9),
  );
  const byLength = Array.from({ length: 32 }, (_, i) => {
    const length = i + 1;
    const first =
      length < 7 ? 2 ** length : length === 7 ? 64 : length < 10 ? 2 ** (length - 1) : 0;
    return [...u32(first), ...u32(length === 7 ? 127 : length === 10 ? 575 : 0)];
  });
  const huff = [...ascii('HUFF'), ...u32(24), ...u32(24), ...u32(24 + 1024), ...u32(0), ...u32(0)];
  huff.push(...byStart.flat(), ...byLength.flat());

  const pack = (part: number[]) => {
    const indexes: number[] = [];
    for (let at = 0; at < part.length;) {
      const nested = the.every((byte, i) => part[at + i] === byte);
      indexes.push(nested ? 0 : single(part[at] ?? 0));
      at += nested ? the.length : 1;
    }
    return write(indexes);
  };
  return { tables: [huff, cdic], pack };
}

export function makeMobi(recipe: MobiRecipe): Uint8Array {
  const { encoding = 'utf-8', compression = 'none', headerLength = 232, extra = [] } = recipe;
  const text = place(recipe.html, encoding);
  const parts: number[][] = [];
  for (let at = 0; at < text.length; at += 4096) parts.push(text.slice(at, at + 4096));
  const { tables, pack } =
    compression === 'huffman' ? huffman(text) : { tables: [], pack: (part: number[]) => part };

  const title = encode(recipe.title ?? 'A Made Book', encoding);
  const items = extra.flatMap(([type, value]) => {
    const bytes = encode(value, encoding);
    return [...u32(type), ...u32(bytes.length + 8), ...bytes];
  });
  const exth = extra.length
    ? [...ascii('EXTH'), ...u32(items.length + 12), ...u32(extra.length), ...items]
    : [];
  const header = new Uint8Array(16 + headerLength).fill(255);
  const set = (offset: number, bytes: readonly number[]) => {
    if (offset + bytes.length <= header.length) header.set(bytes, offset);
  };
  set(0, [...u16(compression === 'huffman' ? 17480 : 1), 0, 0, ...u32(text.length)]);
  set(8, [...u16(parts.length), ...u16(4096), ...u16(recipe.encryption ?? 0), 0, 0]);
  set(16, [...ascii('MOBI'), ...u32(headerLength), ...u32(2)]);
  set(28, [...u32(encoding === 'utf-8' ? 65001 : 1252), ...u32(1), ...u32(6)]);
  set(84, [...u32(header.length + exth.length), ...u32(title.length), ...u32(0x0809)]);
  set(112, [...u32(parts.length + 1), ...u32(tables.length)]);
  set(128, u32(extra.length ? 0x40 : 0));
  set(240, u32(0));

  const records = [[...header, ...exth, ...title], ...parts.map(pack), ...tables];
  const file: number[] = [...ascii('Made_Book'.padEnd(32, '\0')), ...Array<number>(28).fill(0)];
  file.push(...ascii('BOOKMOBI'), ...u32(0), ...u32(0), ...u16(records.length));
  let at = 78 + records.length * 8 + 2;
  records.forEach((record, i) => {
    file.push(...u32(at), ...u32(i * 2));
    at += record.length;
  });
  file.push(0, 0);
  return new Uint8Array([...file, ...records.flat()]);
}
