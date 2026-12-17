import { parseDocument } from 'htmlparser2';
import { isTag, isText, type ChildNode, type Document, type Element } from 'domhandler';

export type { ChildNode, Document, Element };
export { isTag, isText };

/** Package, container and NCX files: strict XML names, case kept. */
export function parseXml(text: string): Document {
  return parseDocument(text, { xmlMode: true });
}

/**
 * Chapter files. Read leniently as HTML, since real EPUBs carry HTML entities (&nbsp;) and other
 * slips a strict XML parser would reject, while still honoring self-closing tags.
 */
export function parseXhtml(text: string): Document {
  return parseDocument(text, {
    xmlMode: false,
    recognizeSelfClosing: true,
    lowerCaseAttributeNames: true,
  });
}

/** "dc:title" → "title", "opf:meta" → "meta". */
export function localName(element: Element): string {
  return (element.name.split(':').pop() ?? '').toLowerCase();
}

/** An attribute by its local name, whatever namespace prefix the file uses. */
export function attribute(element: Element, name: string): string | undefined {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(element.attribs)) {
    if ((key.split(':').pop() ?? '').toLowerCase() === wanted) return value;
  }
  return undefined;
}

export function elements(nodes: readonly ChildNode[]): Element[] {
  return nodes.filter(isTag);
}

/** Every descendant element with this local name, in document order. */
export function findAll(root: Document | Element, name: string): Element[] {
  const found: Element[] = [];
  const visit = (nodes: readonly ChildNode[]) => {
    for (const node of nodes) {
      if (!isTag(node)) continue;
      if (localName(node) === name) found.push(node);
      visit(node.children);
    }
  };
  visit(root.children);
  return found;
}

export function findFirst(root: Document | Element, name: string): Element | undefined {
  return findAll(root, name)[0];
}

/** The text inside an element, whitespace collapsed. */
export function textOf(node: Document | Element): string {
  const parts: string[] = [];
  const visit = (nodes: readonly ChildNode[]) => {
    for (const child of nodes) {
      if (isText(child)) parts.push(child.data);
      else if (isTag(child)) visit(child.children);
    }
  };
  visit(node.children);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/** Plain text from a fragment that may hold tags, such as an EPUB description. */
export function stripTags(html: string): string {
  return textOf(parseXhtml(html));
}
