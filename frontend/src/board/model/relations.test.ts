import { describe, expect, it } from 'vitest';
import { buildHierarchy, type FocusId } from './hierarchy';
import { edgeLabel, groupName, protocolName, rollUp, type VisibleEdge } from './relations';
import { fixtureBoard } from './fixtures';

const b = fixtureBoard();
const h = buildHierarchy(b.elements);

describe('rollUp', () => {
  const cases: { focus: FocusId; edges: string[]; externals: string[] }[] = [
    // At the root, everything inside shop collapses into shop.
    { focus: null, edges: ['web->shop', 'shop->idp'], externals: [] },
    // Inside shop: api↔db is visible, web and idp appear as externals.
    { focus: 'shop', edges: ['web->api', 'api->db', 'api->idp'], externals: ['web', 'idp'] },
    // Inside api: components, plus the outside world.
    { focus: 'api', edges: ['web->ctrl', 'ctrl->repo', 'repo->db', 'ctrl->idp'], externals: ['web', 'db', 'idp'] },
    // A leaf has nothing inside it.
    { focus: 'ctrl', edges: [], externals: [] },
  ];
  it.each(cases)('focus $focus', ({ focus, edges, externals }) => {
    const r = rollUp(h, b.relations, focus);
    expect(r.edges.map((e) => e.key).sort()).toEqual([...edges].sort());
    expect([...r.externals].sort()).toEqual([...externals].sort());
  });

  const open: { name: string; focus: FocusId; open: string[]; edges: string[]; externals: string[] }[] = [
    { name: 'shop open at the root', focus: null, open: ['shop'], edges: ['web->api', 'api->db', 'api->idp'], externals: [] },
    { name: 'shop and api open at the root', focus: null, open: ['shop', 'api'], edges: ['web->ctrl', 'ctrl->repo', 'repo->db', 'api->db', 'ctrl->idp'], externals: [] },
    { name: 'api open inside shop', focus: 'shop', open: ['api'], edges: ['web->ctrl', 'ctrl->repo', 'repo->db', 'api->db', 'ctrl->idp'], externals: ['web', 'idp'] },
  ];
  it.each(open)('$name: arrows reach the children on screen', ({ focus, open, edges, externals }) => {
    const r = rollUp(h, b.relations, focus, new Set(open));
    expect(r.edges.map((e) => e.key).sort()).toEqual([...edges].sort());
    expect([...r.externals].sort()).toEqual([...externals].sort());
  });

  it('merges relations that collapse onto the same edge', () => {
    const shop = rollUp(h, b.relations, 'shop').edges.find((e) => e.key === 'api->db')!;
    expect(shop.relationIds.sort()).toEqual(['r-api-db', 'r-repo-db']);
    expect(shop.protocols).toEqual(['sql']);
    expect(shop.async).toBe(true);
  });

  it('marks edges with an outside end as external', () => {
    const edges = rollUp(h, b.relations, 'shop').edges;
    expect(edges.find((e) => e.key === 'web->api')!.external).toBe(true);
    expect(edges.find((e) => e.key === 'api->db')!.external).toBe(false);
  });
});

describe('edgeLabel', () => {
  const edge = (p: Partial<VisibleEdge>): VisibleEdge => ({
    key: 'a->b', from: 'a', to: 'b', relationIds: ['r'], protocols: [], labels: [], async: false, external: false, ...p,
  });
  const cases: { name: string; e: VisibleEdge; want: string }[] = [
    { name: 'single label', e: edge({ labels: ['reads'], protocols: ['sql'] }), want: 'reads' },
    { name: 'protocols only', e: edge({ protocols: ['http', 'ws'] }), want: 'http · ws' },
    { name: 'count when merged', e: edge({ relationIds: ['a', 'b'], protocols: ['sql'] }), want: 'sql ×2' },
    { name: 'count with nothing else', e: edge({ relationIds: ['a', 'b'] }), want: '×2' },
    { name: 'empty', e: edge({}), want: '' },
  ];
  it.each(cases)('$name', ({ e, want }) => expect(edgeLabel(e)).toBe(want));
});

describe('groupName', () => {
  const cases: { raw: string; want: string | undefined }[] = [
    { raw: 'billing', want: 'billing' },
    { raw: 'order.workers_v2-a', want: 'order.workers_v2-a' },
    { raw: 'order workers', want: 'order-workers' },
    { raw: '  billing', want: 'billing' },
    { raw: '-.billing', want: 'billing' },
    { raw: 'a/b:c', want: 'a-b-c' },
    { raw: '', want: undefined },
    { raw: '   ', want: undefined },
    { raw: 'g'.repeat(80), want: 'g'.repeat(64) },
  ];
  it.each(cases)('$raw → $want', ({ raw, want }) => expect(groupName(raw)).toBe(want));
});

describe('protocolName', () => {
  const cases: { raw: string; want: string | undefined }[] = [
    { raw: 'http', want: 'http' },
    { raw: 'HTTP/2', want: 'http2' },
    { raw: 'gRPC-web', want: 'grpc-web' },
    { raw: 'amqp+tls', want: 'amqp+tls' },
    { raw: 'web socket', want: 'websocket' },
    { raw: '//', want: undefined },
    { raw: '', want: undefined },
    { raw: 'p'.repeat(30), want: 'p'.repeat(16) },
  ];
  it.each(cases)('$raw → $want', ({ raw, want }) => expect(protocolName(raw)).toBe(want));
});
