// Finding a box on a board, whatever level it is on: by its name, what it is
// in the catalog, its technology and its description.
import type { BoardElement } from '../../types';
import { childrenOf, type FocusId, type Hierarchy } from './hierarchy';

export interface Found {
  el: BoardElement;
  /** The names of the boxes it is inside, outermost first. */
  path: string[];
}

/**
 * The boxes holding every word of `query`, those named by it first; with no
 * query, all of them. Otherwise they keep the order the levels nest in.
 * `kindOf` is what a box is in the catalog ("Amazon S3"), which the board
 * does not store.
 */
export function findElements(h: Hierarchy, query: string, kindOf: (el: BoardElement) => string | undefined): Found[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const phrase = words.join(' ');
  const hits: { found: Found; rank: number }[] = [];
  const walk = (parent: FocusId, path: string[]) => {
    for (const el of childrenOf(h, parent)) {
      const name = el.name.toLowerCase();
      const text = [name, kindOf(el), el.technology, el.description].join('\n').toLowerCase();
      if (words.every((w) => text.includes(w))) {
        const rank = name.startsWith(phrase) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2;
        hits.push({ found: { el, path }, rank });
      }
      walk(el.id, [...path, el.name]);
    }
  };
  walk(null, []);
  // A stable sort: boxes of a rank stay in nesting order.
  return hits.sort((a, b) => a.rank - b.rank).map((x) => x.found);
}
