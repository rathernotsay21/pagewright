import { seeded } from '../stats/demo';
import type { NewBook, NewChapter } from './types';

const words = (
  'the and a to of she was it in that you said alice he her as at with on all had for but not ' +
  'little what so they very this be little rabbit queen king time down out way when thought ' +
  'could would there were about again into like went began voice looked round door garden ' +
  'once more first might never quite such great large small long head hand table tea party'
).split(' ');

/** Made-up paragraphs of plain words, `characters` long or a little over. */
function prose(random: () => number, characters: number): string {
  const paragraphs: string[] = [];
  let length = 0;
  while (length < characters) {
    const sentences: string[] = [];
    for (let s = 0; s < 4 + Math.floor(random() * 4); s++) {
      const count = 8 + Math.floor(random() * 12);
      const sentence = Array.from(
        { length: count },
        () => words[Math.floor(random() * words.length)] ?? 'the',
      ).join(' ');
      sentences.push(`${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`);
    }
    const paragraph = sentences.join(' ');
    paragraphs.push(paragraph);
    length += paragraph.length + 2;
  }
  return paragraphs.join('\n\n');
}

/** A cover picture drawn on a canvas, as JPEG bytes about the size of a real book's cover. */
function drawnCover(): Uint8Array | null {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 600;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const random = seeded(3);
  const sky = context.createLinearGradient(0, 0, 400, 600);
  sky.addColorStop(0, '#2f4858');
  sky.addColorStop(1, '#c86b3c');
  context.fillStyle = sky;
  context.fillRect(0, 0, 400, 600);
  // Noise, so the picture costs about what a painted cover does to decode.
  for (let i = 0; i < 1800; i++) {
    context.fillStyle = `hsl(${String(Math.floor(random() * 360))} 45% ${String(30 + Math.floor(random() * 40))}%)`;
    context.fillRect(random() * 400, random() * 600, 2 + random() * 10, 2 + random() * 10);
  }
  context.fillStyle = '#f6f1e7';
  context.font = 'bold 40px serif';
  context.fillText('A BOOK', 110, 90);
  const data = canvas.toDataURL('image/jpeg', 0.85);
  const binary = atob(data.slice(data.indexOf(',') + 1));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/**
 * A big made-up library for previews and speed tests (?shelf=300): one very long book of about
 * a million letters, then short ones. Every book has a cover, as a library of EPUBs does. They
 * come in the order to add them, so the long book, added last, shows first.
 */
export function demoShelf(count: number): NewBook[] {
  const random = seeded(11);
  const cover = drawnCover();
  const book = (index: number, chapters: NewChapter[]): NewBook => ({
    hash: `demo-${String(index)}`,
    title: index === 0 ? 'A Very Long Book' : `Shelf Book ${String(index).padStart(3, '0')}`,
    author: 'Preview Author',
    language: 'en',
    description: '',
    format: 'epub',
    sourceName: `book-${String(index)}.epub`,
    sourcePath: null,
    sourceUrl: null,
    cover,
    coverType: cover ? 'image/jpeg' : null,
    chapters,
  });
  const short = Array.from({ length: 3 }, (_, n) => ({
    title: `Chapter ${String(n + 1)}`,
    skipped: false,
    text: prose(random, 4000),
  }));
  const long = Array.from({ length: 100 }, (_, n) => ({
    title: `Chapter ${String(n + 1)}`,
    skipped: false,
    text: prose(random, 10_000),
  }));
  return Array.from({ length: count }, (_, index) =>
    book(index, index === 0 ? long : short),
  ).reverse();
}
