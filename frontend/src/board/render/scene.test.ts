import { describe, expect, it } from 'vitest';
import { anchorRect, buildScene, focusShowing, ICON_ANCHOR } from './scene';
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

describe('node style', () => {
  const r = { x: 100, y: 50, w: 200, h: 96 };
  const cases: { style: 'card' | 'icon' | undefined; want: typeof r }[] = [
    { style: undefined, want: r },
    { style: 'card', want: r },
    { style: 'icon', want: { x: 100 + (200 - ICON_ANCHOR) / 2, y: 52, w: ICON_ANCHOR, h: ICON_ANCHOR } },
  ];
  it.each(cases)('anchorRect for $style', ({ style, want }) => {
    expect(anchorRect(r, style)).toEqual(want);
  });

  it('a box smaller than the icon anchors to the whole box', () => {
    expect(anchorRect({ x: 0, y: 0, w: 40, h: 30 }, 'icon')).toMatchObject({ w: 30, h: 30 });
  });

  it('in icon style, edges end on the icon, not the invisible box', () => {
    const s = buildScene({ ...b, nodeStyle: 'icon' }, h, null);
    const e = s.edges.find((x) => x.key === 'web->shop')!;
    const web = anchorRect(s.nodes.find((n) => n.id === 'web')!.rect, 'icon');
    const onIcon = [web.x, web.x + web.w].some((x) => Math.abs(e.a.x - x) < 1e-9) || [web.y, web.y + web.h].some((y) => Math.abs(e.a.y - y) < 1e-9);
    expect(onIcon).toBe(true);
    // Rects themselves are unchanged: layout and hit testing do not move.
    expect(s.nodes.map((n) => n.rect)).toEqual(buildScene(b, h, null).nodes.map((n) => n.rect));
  });

  it('in icon style, a packet sits on the icon', () => {
    const s = buildScene({ ...b, nodeStyle: 'icon' }, h, null, frame('arrive', 'web'));
    const web = anchorRect(s.nodes.find((n) => n.id === 'web')!.rect, 'icon');
    expect(s.packet!.pos).toEqual({ x: web.x + web.w / 2, y: web.y + web.h / 2 });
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
