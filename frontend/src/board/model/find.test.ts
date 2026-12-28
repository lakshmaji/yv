import { describe, expect, it } from 'vitest';
import type { BoardElement } from '../../types';
import { findElements } from './find';
import { fixtureBoard } from './fixtures';
import { buildHierarchy } from './hierarchy';

// The fixture, with something to find besides names.
const extra: Record<string, Partial<BoardElement>> = {
  web: { technology: 'React' },
  db: { description: 'Orders and their history' },
  idp: { description: 'Signs web users in' },
};
const h = buildHierarchy(fixtureBoard().elements.map((e) => ({ ...e, ...extra[e.id] })));
const kinds: Record<string, string> = { db: 'PostgreSQL', repo: 'Module' };
const kindOf = (e: BoardElement) => kinds[e.id];

describe('findElements', () => {
  const cases: { name: string; query: string; want: string[] }[] = [
    { name: 'with nothing typed, every box in nesting order', query: '', want: ['web', 'shop', 'api', 'ctrl', 'repo', 'db', 'idp'] },
    { name: 'blank space is nothing typed', query: '  ', want: ['web', 'shop', 'api', 'ctrl', 'repo', 'db', 'idp'] },
    { name: 'by name, whatever the case', query: 'CONTROL', want: ['ctrl'] },
    { name: 'a name starting with it, then holding it, then only mentioning it', query: 's', want: ['shop', 'repo', 'db', 'idp'] },
    { name: 'a name before a description', query: 'web', want: ['web', 'idp'] },
    { name: 'by what it is in the catalog', query: 'postgres', want: ['db'] },
    { name: 'by technology', query: 'react', want: ['web'] },
    { name: 'by description', query: 'history', want: ['db'] },
    { name: 'every word, in any of them', query: 'db orders', want: ['db'] },
    { name: 'one word missing is no match', query: 'db react', want: [] },
    { name: 'a board has no such box', query: 'kafka', want: [] },
  ];
  it.each(cases)('$name', ({ query, want }) => {
    expect(findElements(h, query, kindOf).map((f) => f.el.id)).toEqual(want);
  });

  const paths: { id: string; path: string[] }[] = [
    { id: 'web', path: [] },
    { id: 'db', path: ['Shop'] },
    { id: 'ctrl', path: ['Shop', 'API'] },
  ];
  it.each(paths)('says $id is inside $path', ({ id, path }) => {
    expect(findElements(h, '', kindOf).find((f) => f.el.id === id)?.path).toEqual(path);
  });
});
