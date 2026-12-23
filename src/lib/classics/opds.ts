import {
  attribute,
  elements,
  findFirst,
  localName,
  parseXml,
  textOf,
  type Element,
} from '../import/markup';

/** One entry of an OPDS (Atom) catalog feed. */
export interface OpdsEntry {
  readonly id: string;
  readonly title: string;
  /** Free text; Project Gutenberg's search puts the author here. */
  readonly content: string;
  readonly links: readonly OpdsLink[];
}

export interface OpdsLink {
  readonly rel: string;
  readonly type: string;
  readonly href: string;
}

export interface OpdsFeed {
  readonly entries: readonly OpdsEntry[];
  /** The next page of results, as written in the feed (often relative). */
  readonly next: string | undefined;
}

const linkOf = (link: Element): OpdsLink => ({
  rel: attribute(link, 'rel') ?? '',
  type: attribute(link, 'type') ?? '',
  href: attribute(link, 'href') ?? '',
});

/** Reads an OPDS 1 feed. Anything that isn't one, such as an error page, gives undefined. */
export function parseOpds(xml: string): OpdsFeed | undefined {
  const feed = findFirst(parseXml(xml), 'feed');
  if (!feed) return undefined;
  const children = elements(feed.children);
  const entries = children
    .filter((element) => localName(element) === 'entry')
    .map((entry): OpdsEntry => {
      const fields = elements(entry.children);
      const field = (name: string) => {
        const element = fields.find((child) => localName(child) === name);
        return element ? textOf(element) : '';
      };
      return {
        id: field('id'),
        title: field('title'),
        content: field('content'),
        links: fields.filter((child) => localName(child) === 'link').map(linkOf),
      };
    });
  // The feed's own links sit directly in it; each entry carries its own.
  const next = children
    .filter((element) => localName(element) === 'link')
    .map(linkOf)
    .find((link) => link.rel === 'next');
  return { entries, next: next?.href };
}
