import { describe, expect, it } from 'vitest';
import { buildScene, focusShowing } from './scene';
import { buildHierarchy, type FocusId } from '../model/hierarchy';
import { fixtureBoard } from '../model/fixtures';
import type { Frame, FrameKind } from '../sim/trace';

const b = fixtureBoard();
const h = buildHierarchy(b.elements);

const frame = (kind: FrameKind, at: string, extra: Partial<Frame> = {}): Frame => ({
  index: 0, t: 0, lane: 0, kind, at, packet: { id: 'p', lane: 0, kind: 'request' }, ...extra,
});

describe('nodes per level', () => {
  const cases: { focus: FocusId; nodes: string[]; ghosts: string[] }[] = [
    { focus: null, nodes: ['web', 'shop', 'idp'], ghosts: [] },
    { focus: 'shop', nodes: ['api', 'db', 'web', 'idp'], ghosts: ['web', 'idp'] },
    { focus: 'api', nodes: ['ctrl', 'repo', 'web', 'db', 'idp'], ghosts: ['web', 'db', 'idp'] },
  ];
  it.each(cases)('focus $focus', ({ focus, nodes, ghosts }) => {
    const s = buildScene(b, h, focus);
    expect(s.nodes.map((n) => n.id).sort()).toEqual([...nodes].sort());
    expect(s.nodes.filter((n) => n.ghost).map((n) => n.id).sort()).toEqual([...ghosts].sort());
  });

  it('flags nodes that can be drilled into', () => {
    const s = buildScene(b, h, null);
    expect(Object.fromEntries(s.nodes.map((n) => [n.id, n.hasChildren]))).toEqual({ web: false, shop: true, idp: false });
  });

  it('callers go left of the level, callees right', () => {
    const s = buildScene(b, h, 'shop');
    const x = (id: string) => s.nodes.find((n) => n.id === id)!.rect.x;
    expect(x('web')).toBeLessThan(x('api'));
    expect(x('idp')).toBeGreaterThan(x('api'));
  });
});

describe('edges', () => {
  it('connect border to border', () => {
    const s = buildScene(b, h, null);
    const e = s.edges.find((x) => x.key === 'web->shop')!;
    const web = s.nodes.find((n) => n.id === 'web')!.rect;
    const onBorder = e.a.x === web.x || e.a.x === web.x + web.w || e.a.y === web.y || e.a.y === web.y + web.h;
    expect(onBorder).toBe(true);
  });

  it('marks the relation being travelled as active', () => {
    const s = buildScene(b, h, 'api', frame('send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' }));
    expect(s.edges.filter((e) => e.active).map((e) => e.key)).toEqual(['ctrl->repo']);
  });
});

describe('packet position', () => {
  const cases: {
    name: string; focus: FocusId; f: Frame; progress?: number;
    here?: string; inside?: string; offscreen?: string | null; onEdge?: boolean;
  }[] = [
    { name: 'arriving at a visible node', focus: 'api', f: frame('arrive', 'ctrl'), here: 'ctrl' },
    { name: 'deep arrival pulses the containing box', focus: null, f: frame('arrive', 'ctrl'), inside: 'shop' },
    { name: 'travelling between visible boxes is on the edge', focus: null,
      f: frame('send', 'web', { to: 'ctrl', relationId: 'r-web-ctrl' }), progress: 0.5, onEdge: true },
    { name: 'travelling inside one box stays in it', focus: null,
      f: frame('send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' }), inside: 'shop' },
    { name: 'arriving at a ghost neighbour', focus: 'api', f: frame('arrive', 'web'), here: 'web' },
    { name: 'invisible from a leaf', focus: 'ctrl', f: frame('arrive', 'web'), offscreen: 'web' },
  ];
  it.each(cases)('$name', ({ focus, f, progress, here, inside, offscreen, onEdge }) => {
    const s = buildScene(b, h, focus, f, progress ?? 1);
    expect(s.nodes.find((n) => n.packet === 'here')?.id).toBe(here);
    expect(s.nodes.find((n) => n.packet === 'inside')?.id).toBe(inside);
    expect(s.offscreen).toBe(offscreen ?? null);
    if (onEdge) {
      const web = s.nodes.find((n) => n.id === 'web')!.rect;
      const shop = s.nodes.find((n) => n.id === 'shop')!.rect;
      expect(s.packet!.pos.x).toBeGreaterThan(web.x + web.w / 2);
      expect(s.packet!.pos.x).toBeLessThan(shop.x + shop.w / 2);
    }
  });

  it('marks error frames', () => {
    const s = buildScene(b, h, 'api', frame('error', 'ctrl', { error: true }));
    expect(s.packet!.error).toBe(true);
    expect(s.nodes.find((n) => n.id === 'ctrl')!.error).toBe(true);
  });

  it('colours responses', () => {
    const s = buildScene(b, h, 'api', frame('return', 'repo', { to: 'ctrl', packet: { id: 'p', lane: 0, kind: 'response' } }));
    expect(s.packet!.response).toBe(true);
  });
});

describe('focusShowing', () => {
  const cases: { id: string; want: FocusId }[] = [
    { id: 'ctrl', want: 'api' },
    { id: 'api', want: 'shop' },
    { id: 'web', want: null },
  ];
  it.each(cases)('$id is shown inside $want', ({ id, want }) => expect(focusShowing(h, id)).toBe(want));
});
