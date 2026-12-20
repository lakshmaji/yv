import { describe, expect, it } from 'vitest';
import { elementTransforms, findTransform, relationTransforms, transformsAt } from './resolve';
import { buildHierarchy } from '../model/hierarchy';
import { applyEdit } from '../model/edits';
import { fixtureBoard } from '../model/fixtures';
import type { Board } from '../../types';
import type { Scope } from '../model/scope';

function board(): Board {
  let b = fixtureBoard();
  const set = (scope: Scope, ids: string[], disabled: string[] = []) => {
    b = applyEdit(b, {
      type: 'setTransforms', scope,
      transforms: ids.map((id) => ({ id, ops: [{ op: 'log' }], disabled: disabled.includes(id) || undefined })),
    });
  };
  set({ kind: 'board' }, ['b1', 'b2']);
  set({ kind: 'element', id: 'shop' }, ['shop1']);
  set({ kind: 'element', id: 'api' }, ['api1', 'api-off'], ['api-off']);
  set({ kind: 'element', id: 'ctrl' }, ['ctrl1']);
  set({ kind: 'relation', id: 'r-repo-db' }, ['rel1']);
  set({ kind: 'workflow', id: 'w' }, ['wf1']);
  return b;
}

describe('elementTransforms order', () => {
  const b = board();
  const h = buildHierarchy(b.elements);
  const wf = b.workflows![0];
  const cases: { at: string; withWorkflow: boolean; want: string[] }[] = [
    { at: 'ctrl', withWorkflow: true, want: ['b1', 'b2', 'shop1', 'api1', 'ctrl1', 'wf1'] },
    { at: 'ctrl', withWorkflow: false, want: ['b1', 'b2', 'shop1', 'api1', 'ctrl1'] },
    { at: 'api', withWorkflow: true, want: ['b1', 'b2', 'shop1', 'api1', 'wf1'] },
    { at: 'web', withWorkflow: true, want: ['b1', 'b2', 'wf1'] },
    { at: 'db', withWorkflow: false, want: ['b1', 'b2', 'shop1'] },
  ];
  it.each(cases)('at $at (workflow: $withWorkflow)', ({ at, withWorkflow, want }) => {
    expect(elementTransforms(b, h, at, withWorkflow ? wf : undefined).map((r) => r.transform.id)).toEqual(want);
  });

  it('labels each with the scope it came from', () => {
    const scopes = elementTransforms(b, h, 'ctrl', wf).map((r) => r.scope);
    expect(scopes).toEqual([
      { kind: 'board' }, { kind: 'board' },
      { kind: 'element', id: 'shop' }, { kind: 'element', id: 'api' }, { kind: 'element', id: 'ctrl' },
      { kind: 'workflow', id: 'w' },
    ]);
  });
});

describe('relationTransforms', () => {
  const b = board();
  const cases = [
    { rel: 'r-repo-db', want: ['rel1'] },
    { rel: 'r-web-ctrl', want: [] },
    { rel: 'ghost', want: [] },
  ];
  it.each(cases)('$rel', ({ rel, want }) => {
    expect(relationTransforms(b, rel).map((r) => r.transform.id)).toEqual(want);
  });
});

describe('findTransform and transformsAt', () => {
  const b = board();
  const cases: { id: string; scope: Scope | undefined }[] = [
    { id: 'b2', scope: { kind: 'board' } },
    { id: 'api-off', scope: { kind: 'element', id: 'api' } },
    { id: 'rel1', scope: { kind: 'relation', id: 'r-repo-db' } },
    { id: 'wf1', scope: { kind: 'workflow', id: 'w' } },
    { id: 'ghost', scope: undefined },
  ];
  it.each(cases)('$id', ({ id, scope }) => {
    expect(findTransform(b, id)?.scope).toEqual(scope);
    if (scope) expect(transformsAt(b, scope).some((t) => t.id === id)).toBe(true);
  });
});
