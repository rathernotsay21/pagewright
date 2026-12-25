import {
  isTag,
  isText,
  localName,
  textOf,
  type ChildNode,
  type Document,
  type Element,
} from './markup';

/** What one chapter file holds, ready to be split into chapters at table-of-contents anchors. */
export interface FileText {
  readonly paragraphs: string[];
  /** Where each wanted anchor falls: the index of the first paragraph after it. */
  readonly marks: Map<string, number>;
  /** Headings, which aren't typed but can name a chapter the table of contents doesn't. */
  readonly headings: { readonly at: number; readonly text: string }[];
  /** The epub:type of the body or its first section, such as "cover" or "toc". */
  readonly kind: string;
}

const blocks = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'body',
  'caption',
  'center',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'footer',
  'form',
  'header',
  'hgroup',
  'hr',
  'li',
  'main',
  'ol',
  'p',
  'pagebreak',
  'pre',
  'section',
  'summary',
  'table',
  'td',
  'th',
  'tr',
  'ul',
]);
const headings = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const unseen = new Set([
  'audio',
  'button',
  'canvas',
  'embed',
  'figure',
  'head',
  'iframe',
  'img',
  'input',
  'math',
  'nav',
  'noscript',
  'object',
  'script',
  'select',
  'style',
  'svg',
  'template',
  'textarea',
  'video',
]);
const noteTypes = /\b(noteref|footnotes?|endnotes?|rearnotes?|note|pagebreak|annoref|annotation)\b/;
const noteRoles = /\bdoc-(noteref|footnote|endnotes?|pagebreak|backlink)\b/;
const noteClasses = /\b(pagenum|pageno|page-?number|fnanchor|footnotes?|noteref|pg-boilerplate)\b/i;
const boilerplateIds = /^pg-(header|footer)$/;
const noteMark = /^[[(]?(\d{1,3}|[*†‡§a-z])[\])]?$/;

/**
 * Project Gutenberg's ebooks without pictures put each picture's description, or its file name, in
 * its place: "[Illustration: Edmond Dantès]", "20009m". A picture of a chapter's first letter or of
 * its heading stands for real text, so those stay.
 */
function pictureStandIn(element: Element): boolean {
  if (!(element.attribs['id'] ?? '').startsWith('img_') || textOf(element).length <= 3)
    return false;
  for (let outer = element.parent; outer; outer = outer.parent) {
    if (isTag(outer) && headings.has(localName(outer))) return false;
  }
  return true;
}

/** A link to a place in the book. Kindle books name the place by its position. */
export const linksInside = (element: Element) =>
  /#|^kindle:pos:/.test(element.attribs['href'] ?? '') || 'filepos' in element.attribs;

/** Elements whose text isn't part of the book's reading text. */
function dropped(element: Element): boolean {
  const name = localName(element);
  if (unseen.has(name)) return true;
  if (pictureStandIn(element)) return true;
  const type = element.attribs['epub:type'] ?? '';
  if (noteTypes.test(type)) return true;
  if (noteRoles.test(element.attribs['role'] ?? '')) return true;
  if (noteClasses.test(element.attribs['class'] ?? '')) return true;
  if (boilerplateIds.test(element.attribs['id'] ?? '')) return true;
  if ('hidden' in element.attribs) return true;
  const style = (element.attribs['style'] ?? '').replace(/\s/g, '').toLowerCase();
  if (style.includes('display:none') || style.includes('visibility:hidden')) return true;
  // A footnote reference: a short "[12]", "*" or "a" link to a fragment, alone or in a <sup>.
  if (name === 'a' && linksInside(element) && noteMark.test(textOf(element))) return true;
  if (
    name === 'sup' &&
    element.children.some((child) => isTag(child) && localName(child) === 'a')
  ) {
    return noteMark.test(textOf(element));
  }
  return false;
}

export function extractText(document: Document, anchors: ReadonlySet<string>): FileText {
  const paragraphs: string[] = [];
  const marks = new Map<string, number>();
  const found: { at: number; text: string }[] = [];
  let parts: string[] = [];
  let pre = 0;

  const flush = () => {
    const text = parts
      .join('')
      .split('\n')
      .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    if (text) paragraphs.push(text);
    parts = [];
  };

  const markAnchors = (element: Element) => {
    const id = element.attribs['id'] ?? element.attribs['name'];
    if (id !== undefined && anchors.has(id) && !marks.has(id)) {
      flush();
      marks.set(id, paragraphs.length);
    }
  };

  const markWithin = (nodes: readonly ChildNode[]) => {
    for (const node of nodes) {
      if (!isTag(node)) continue;
      markAnchors(node);
      markWithin(node.children);
    }
  };

  const visit = (nodes: readonly ChildNode[]) => {
    for (const node of nodes) {
      if (isText(node)) {
        parts.push(pre ? node.data.replace(/\r\n?/g, '\n') : node.data.replace(/\s+/g, ' '));
        continue;
      }
      if (!isTag(node)) continue;
      const name = localName(node);
      markAnchors(node);
      if (dropped(node)) {
        markWithin(node.children);
        continue;
      }
      if (name === 'br') {
        parts.push('\n');
        continue;
      }
      // A heading is a paragraph of its own, typed like the rest; it also names its chapter.
      if (headings.has(name)) {
        flush();
        const at = paragraphs.length;
        visit(node.children);
        flush();
        const text = textOf(node);
        if (text && paragraphs.length > at) found.push({ at, text });
        continue;
      }
      const block = blocks.has(name);
      if (block) flush();
      if (name === 'pre') pre += 1;
      visit(node.children);
      if (name === 'pre') pre -= 1;
      if (block) flush();
    }
  };

  const body = findBody(document);
  visit(body ? body.children : document.children);
  flush();
  return { paragraphs, marks, headings: found, kind: kindOf(body) };
}

function findBody(document: Document): Element | undefined {
  const search = (nodes: readonly ChildNode[]): Element | undefined => {
    for (const node of nodes) {
      if (!isTag(node)) continue;
      if (localName(node) === 'body') return node;
      const inside = search(node.children);
      if (inside) return inside;
    }
    return undefined;
  };
  return search(document.children);
}

function kindOf(body: Element | undefined): string {
  if (!body) return '';
  const own = body.attribs['epub:type'];
  if (own) return own;
  const first = body.children.find(
    (child): child is Element =>
      isTag(child) && ['section', 'div', 'article'].includes(localName(child)),
  );
  return first?.attribs['epub:type'] ?? '';
}
