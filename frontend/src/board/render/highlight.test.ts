import { describe, expect, it } from 'vitest';
import { buildHierarchy } from '../model/hierarchy';
import { fixtureBoard } from '../model/fixtures';
import type { Scope } from '../model/scope';
import { applyHighlight, highlightFor } from './highlight';
import { buildBirdsEyeScene, buildScene } from './scene';

const b = fixtureBoard();
const h = buildHierarchy(b.elements);
const level = buildScene(b, h, 'api');
const bird = buildBirdsEyeScene(b, h);

describe('highlightFor', () => {
  const cases: { name: string; scene: typeof level; sel: Scope | null; edges: string[] | null; nodes?: string[] }[] = [
    { name: 'nothing selected', scene: level, sel: null, edges: null },
    { name: 'the board selected', scene: level, sel: { kind: 'board' }, edges: null },
    { name: 'a workflow selected', scene: level, sel: { kind: 'workflow', id: 'w' }, edges: null },
    { name: 'an arrow: it and its two ends', scene: level, sel: { kind: 'relation', id: 'r-ctrl-repo' }, edges: ['ctrl->repo'], nodes: ['ctrl', 'repo'] },
    { name: 'an arrow not drawn here', scene: buildScene(b, h, null), sel: { kind: 'relation', id: 'r-ctrl-repo' }, edges: null },
    { name: 'a box: every arrow in and out', scene: level, sel: { kind: 'element', id: 'ctrl' }, edges: ['ctrl->idp', 'ctrl->repo', 'web->ctrl'], nodes: ['ctrl', 'idp', 'repo', 'web'] },
    { name: 'a box with no arrows: just itself', scene: buildScene({ ...b, relations: [] }, h, 'api'), sel: { kind: 'element', id: 'ctrl' }, edges: [], nodes: ['ctrl'] },
    { name: 'a box not drawn here', scene: level, sel: { kind: 'element', id: 'shop' }, edges: null },
    { name: "bird's-eye arrow", scene: bird, sel: { kind: 'relation', id: 'r-repo-db' }, edges: ['r-repo-db'], nodes: ['db', 'repo'] },
    {
      name: "bird's-eye group: arrows of everything inside", scene: bird, sel: { kind: 'element', id: 'api' },
      edges: ['r-api-db', 'r-ctrl-idp', 'r-ctrl-repo', 'r-repo-db', 'r-web-ctrl'], nodes: ['api', 'ctrl', 'db', 'idp', 'repo', 'web'],
    },
  ];
  it.each(cases)('$name', ({ scene, sel, edges, nodes }) => {
    const hl = highlightFor(scene, h, sel);
    if (edges === null) return expect(hl).toBeNull();
    expect([...hl!.edges].sort()).toEqual(edges);
    expect([...hl!.nodes].sort()).toEqual(nodes);
  });
});

describe('applyHighlight', () => {
  it('without a highlight, the scene is untouched', () => expect(applyHighlight(level, null)).toBe(level));

  const sc = applyHighlight(level, highlightFor(level, h, { kind: 'relation', id: 'r-ctrl-repo' }));
  it('lit arrows are focus, the rest dim, and lit ones paint last', () => {
    expect(sc.edges.map((e) => e.emphasis)).toEqual([...sc.edges.map(() => 'dim').slice(1), 'focus']);
    expect(sc.edges[sc.edges.length - 1].key).toBe('ctrl->repo');
  });
  it('boxes off the highlight are dim; its ends are linked', () => {
    const by = Object.fromEntries(sc.nodes.map((n) => [n.id, { dim: !!n.dim, linked: !!n.linked }]));
    expect(by.ctrl).toEqual({ dim: false, linked: true });
    expect(by.repo).toEqual({ dim: false, linked: true });
    expect(by.idp).toEqual({ dim: true, linked: false });
  });
  it('frames are never dimmed', () => {
    const s = applyHighlight(bird, highlightFor(bird, h, { kind: 'relation', id: 'r-web-ctrl' }));
    for (const n of s.nodes.filter((x) => x.frame)) expect(n.dim).toBeFalsy();
  });
  it('does not change the scene it was given', () => {
    expect(level.edges.some((e) => e.emphasis)).toBe(false);
    expect(level.nodes.some((n) => n.dim)).toBe(false);
  });
});
