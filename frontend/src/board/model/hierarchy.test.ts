import { describe, expect, it } from 'vitest';
import {
  ancestorsOf, buildHierarchy, childrenOf, clampLevel, externalRepresentative, hasChildren,
  isUnder, pathTo, representative, representativeOpen, subtreeIds, type FocusId,
} from './hierarchy';
import { fixtureBoard } from './fixtures';
import type { C4Level } from '../../types';

const h = buildHierarchy(fixtureBoard().elements);

describe('childrenOf', () => {
  const cases: { focus: FocusId; want: string[] }[] = [
    { focus: null, want: ['web', 'shop', 'idp'] },
    { focus: 'shop', want: ['api', 'db'] },
    { focus: 'api', want: ['ctrl', 'repo'] },
    { focus: 'ctrl', want: [] },
    { focus: 'ghost', want: [] },
  ];
  it.each(cases)('children of $focus', ({ focus, want }) => {
    expect(childrenOf(h, focus).map((e) => e.id)).toEqual(want);
  });

  it('puts an element with a dangling parent at the root', () => {
    const hh = buildHierarchy([{ id: 'x', parentId: 'gone', level: 'context', name: 'x' }]);
    expect(childrenOf(hh, null).map((e) => e.id)).toEqual(['x']);
  });
});

describe('ancestors and paths', () => {
  const cases: { id: string; ancestors: string[]; path: string[]; leaf: boolean }[] = [
    { id: 'ctrl', ancestors: ['api', 'shop'], path: ['shop', 'api', 'ctrl'], leaf: true },
    { id: 'api', ancestors: ['shop'], path: ['shop', 'api'], leaf: false },
    { id: 'web', ancestors: [], path: ['web'], leaf: true },
  ];
  it.each(cases)('$id', ({ id, ancestors, path, leaf }) => {
    expect(ancestorsOf(h, id)).toEqual(ancestors);
    expect(pathTo(h, id).map((e) => e.id)).toEqual(path);
    expect(hasChildren(h, id)).toBe(!leaf);
  });

  it('pathTo(null) is empty', () => expect(pathTo(h, null)).toEqual([]));

  it('stops on a cycle', () => {
    const cyc = buildHierarchy([
      { id: 'a', parentId: 'b', level: 'context', name: 'a' },
      { id: 'b', parentId: 'a', level: 'context', name: 'b' },
    ]);
    expect(ancestorsOf(cyc, 'a')).toEqual(['b']);
  });
});

describe('isUnder', () => {
  const cases: { id: string; anc: FocusId; want: boolean }[] = [
    { id: 'ctrl', anc: 'shop', want: true },
    { id: 'ctrl', anc: 'api', want: true },
    { id: 'ctrl', anc: null, want: true },
    { id: 'shop', anc: 'shop', want: false },
    { id: 'web', anc: 'shop', want: false },
    { id: 'ghost', anc: null, want: false },
  ];
  it.each(cases)('$id under $anc = $want', ({ id, anc, want }) => {
    expect(isUnder(h, id, anc)).toBe(want);
  });
});

describe('representative', () => {
  const cases: { id: string; focus: FocusId; want: string | null }[] = [
    { id: 'ctrl', focus: null, want: 'shop' },
    { id: 'ctrl', focus: 'shop', want: 'api' },
    { id: 'ctrl', focus: 'api', want: 'ctrl' },
    { id: 'web', focus: 'shop', want: null },
    { id: 'shop', focus: 'shop', want: null },
    { id: 'ghost', focus: null, want: null },
  ];
  it.each(cases)('$id in $focus → $want', ({ id, focus, want }) => {
    expect(representative(h, id, focus)).toBe(want);
  });
});

describe('representativeOpen', () => {
  const cases: { name: string; id: string; focus: FocusId; open: string[]; want: string | null }[] = [
    { name: 'nothing open is representative', id: 'ctrl', focus: null, open: [], want: 'shop' },
    { name: 'an open box shows its child', id: 'ctrl', focus: null, open: ['shop'], want: 'api' },
    { name: 'open all the way down', id: 'ctrl', focus: null, open: ['shop', 'api'], want: 'ctrl' },
    { name: 'an open box under a closed one is not on screen', id: 'ctrl', focus: null, open: ['api'], want: 'shop' },
    { name: 'the element itself, open or not', id: 'api', focus: null, open: ['shop', 'api'], want: 'api' },
    { name: 'outside the focus', id: 'web', focus: 'shop', open: ['shop'], want: null },
  ];
  it.each(cases)('$name', ({ id, focus, open, want }) => {
    expect(representativeOpen(h, id, focus, new Set(open))).toBe(want);
  });
});

describe('externalRepresentative', () => {
  const cases: { id: string; focus: FocusId; want: string | null }[] = [
    { id: 'web', focus: 'shop', want: 'web' },
    { id: 'web', focus: 'api', want: 'web' },
    { id: 'db', focus: 'api', want: 'db' },
    { id: 'idp', focus: 'api', want: 'idp' },
    { id: 'ctrl', focus: 'api', want: null },
    { id: 'web', focus: null, want: null },
    { id: 'api', focus: 'api', want: null },
  ];
  it.each(cases)('$id outside $focus → $want', ({ id, focus, want }) => {
    expect(externalRepresentative(h, id, focus)).toBe(want);
  });
});

describe('subtreeIds', () => {
  const cases = [
    { id: 'shop', want: ['shop', 'api', 'ctrl', 'repo', 'db'] },
    { id: 'api', want: ['api', 'ctrl', 'repo'] },
    { id: 'web', want: ['web'] },
  ];
  it.each(cases)('$id', ({ id, want }) => {
    expect([...subtreeIds(h, id)].sort()).toEqual([...want].sort());
  });
});

describe('clampLevel', () => {
  const cases: { wanted: C4Level; parent: C4Level | null; want: C4Level }[] = [
    { wanted: 'context', parent: null, want: 'context' },
    { wanted: 'context', parent: 'container', want: 'container' },
    { wanted: 'container', parent: 'context', want: 'container' },
    { wanted: 'container', parent: 'component', want: 'component' },
    { wanted: 'code', parent: 'context', want: 'code' },
  ];
  it.each(cases)('$wanted in $parent → $want', ({ wanted, parent, want }) => {
    expect(clampLevel(wanted, parent)).toBe(want);
  });
});
