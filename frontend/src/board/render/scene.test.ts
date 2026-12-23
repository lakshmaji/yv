import { describe, expect, it } from 'vitest';
import { anchorRect, buildBirdsEyeScene, buildScene, focusShowing, ICON_ANCHOR, type SceneEdge } from './scene';
import { buildHierarchy, type FocusId } from '../model/hierarchy';
import { fixtureBoard } from '../model/fixtures';
import type { Frame, FrameKind } from '../sim/trace';
import type { Board, BoardRoute, EdgeStyle } from '../../types';
import { protocolColor } from './colors';
import { KIND_COLORS } from './boxColors';
import { pointAlong, viaOf } from './route';
import { center } from './geometry';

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

describe('arrow style', () => {
  const axisAligned = (ps: { x: number; y: number }[]) => ps.every((p, i) => i === 0 || p.x === ps[i - 1].x || p.y === ps[i - 1].y);
  const cases: { style: EdgeStyle | undefined; check: (ps: { x: number; y: number }[]) => boolean }[] = [
    { style: undefined, check: (ps) => ps.length === 2 },
    { style: 'straight', check: (ps) => ps.length === 2 },
    { style: 'orthogonal', check: axisAligned },
    { style: 'curved', check: (ps) => ps.length > 2 },
  ];
  it.each(cases)('$style, at a level and in bird\'s-eye', ({ style, check }) => {
    const board: Board = { ...b, edgeStyle: style };
    for (const s of [buildScene(board, h, 'api'), buildBirdsEyeScene(board, h)]) {
      expect(s.edges.length).toBeGreaterThan(0);
      for (const e of s.edges) {
        expect(check(e.points)).toBe(true);
        expect(e.a).toEqual(e.points[0]);
        expect(e.b).toEqual(e.points[e.points.length - 1]);
      }
    }
  });
});

describe('arrow colour', () => {
  const cases: { name: string; board: Partial<Board>; key: string; focus: FocusId; want: string | undefined }[] = [
    { name: 'by protocol', board: {}, key: 'ctrl->repo', focus: 'api', want: protocolColor('call') },
    { name: 'plain board', board: { edgeColors: 'plain' }, key: 'ctrl->repo', focus: 'api', want: undefined },
    {
      name: 'own colour wins', focus: 'api', key: 'ctrl->repo', want: '#123456',
      board: { relations: b.relations.map((r) => (r.id === 'r-ctrl-repo' ? { ...r, color: '#123456' } : r)) },
    },
    // At the top level web->shop stands for an http call; shop->idp likewise.
    { name: 'rolled up, all agree', board: {}, key: 'web->shop', focus: null, want: protocolColor('http') },
  ];
  it.each(cases)('$name', ({ board, key, focus, want }) => {
    const s = buildScene({ ...b, ...board }, h, focus);
    expect(s.edges.find((e) => e.key === key)?.color).toBe(want);
  });

  it("bird's-eye colours each relation", () => {
    const s = buildBirdsEyeScene(b, h);
    expect(s.edges.find((e) => e.key === 'r-repo-db')!.color).toBe(protocolColor('sql'));
  });
});

describe('packet follows the arrow', () => {
  const board: Board = { ...b, edgeStyle: 'orthogonal' };
  const cases: { name: string; f: Frame; progress: number; reverse: boolean }[] = [
    { name: 'a send, half way', f: frame('send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' }), progress: 0.5, reverse: false },
    { name: 'a send, a quarter way', f: frame('send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' }), progress: 0.25, reverse: false },
    { name: 'a reply runs it backwards', f: frame('return', 'repo', { to: 'ctrl', relationId: 'r-ctrl-repo' }), progress: 0.25, reverse: true },
  ];
  it.each(cases)('$name', ({ f, progress, reverse }) => {
    for (const s of [buildScene(board, h, 'api', f, progress), buildBirdsEyeScene(board, h, f, progress)]) {
      const e = s.edges.find((x) => x.relationIds.includes('r-ctrl-repo'))!;
      const mid = (id: string) => center(anchorRect(s.nodes.find((n) => n.id === id)!.rect, board.nodeStyle));
      const path = reverse ? [mid('repo'), ...[...e.points].reverse(), mid('ctrl')] : [mid('ctrl'), ...e.points, mid('repo')];
      expect(s.packet!.pos).toEqual(pointAlong(path, progress));
    }
  });

  it('sets off from the centre of the box, as a packet at rest sits', () => {
    const f = frame('send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' });
    const rest = buildScene(board, h, 'api', frame('arrive', 'ctrl'));
    expect(buildScene(board, h, 'api', f, 0).packet!.pos).toEqual(rest.packet!.pos);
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

describe('other lanes in flight', () => {
  const lane = (n: number, kind: FrameKind, at: string, extra: Partial<Frame> = {}) =>
    frame(kind, at, { lane: n, packet: { id: `p${n}`, lane: n, kind: 'message' }, ...extra });
  const near = (pos: { x: number; y: number }, id: string, scene: ReturnType<typeof buildScene>) => {
    const n = scene.nodes.find((x) => x.id === id)!;
    const c = { x: n.rect.x + n.rect.w / 2, y: n.rect.y + n.rect.h / 2 };
    return Math.hypot(pos.x - c.x, pos.y - c.y) <= 10;
  };

  const cases: { name: string; focus: FocusId; running: Frame[]; at: (string | null)[]; lit: string[] }[] = [
    { name: 'none', focus: null, running: [], at: [], lit: [] },
    { name: 'resting at an element on this level', focus: 'shop', running: [lane(1, 'arrive', 'db')], at: ['db'], lit: [] },
    { name: 'inside a box: drawn on the box', focus: null, running: [lane(1, 'arrive', 'repo')], at: ['shop'], lit: [] },
    { name: 'moving: drawn where it is going, its edge lit', focus: 'api', running: [lane(1, 'send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' })], at: ['repo'], lit: ['r-ctrl-repo'] },
    { name: 'two lanes at once', focus: 'shop', running: [lane(1, 'arrive', 'db'), lane(2, 'arrive', 'api')], at: ['db', 'api'], lit: [] },
  ];
  it.each(cases)('$name', ({ focus, running, at, lit }) => {
    const s = buildScene(b, h, focus, frame('arrive', 'web'), 1, running);
    expect(s.others).toHaveLength(at.length);
    s.others.forEach((o, i) => {
      expect(o.lane).toBe(running[i].lane);
      expect(near(o.pos, at[i]!, s), `lane ${o.lane} near ${at[i]}`).toBe(true);
    });
    expect(s.edges.filter((e) => e.active).flatMap((e) => e.relationIds).sort()).toEqual(expect.arrayContaining(lit));
  });

  it('lanes at the same element are drawn apart', () => {
    const s = buildScene(b, h, 'shop', undefined, 1, [lane(1, 'arrive', 'db'), lane(2, 'arrive', 'db')]);
    expect(s.others[0].pos).not.toEqual(s.others[1].pos);
  });

  it("bird's-eye draws them at their real element", () => {
    const s = buildBirdsEyeScene(b, h, frame('arrive', 'web'), 1, [lane(1, 'arrive', 'repo'), lane(2, 'send', 'ctrl', { to: 'idp', relationId: 'r-ctrl-idp' })]);
    expect(s.others).toHaveLength(2);
    expect(near(s.others[0].pos, 'repo', s as ReturnType<typeof buildScene>)).toBe(true);
    expect(near(s.others[1].pos, 'idp', s as ReturnType<typeof buildScene>)).toBe(true);
    expect(s.edges.find((e) => e.key === 'r-ctrl-idp')!.active).toBe(true);
  });
});

describe('expanded in place', () => {
  const cases: { name: string; focus: FocusId; open: string[]; nodes: string[]; frames: [string, number][]; edges: string[] }[] = [
    {
      name: 'an open box shows its children and the arrows reach them', focus: null, open: ['shop'],
      nodes: ['web', 'shop', 'api', 'db', 'idp'], frames: [['shop', 0]], edges: ['web->api', 'api->db', 'api->idp'],
    },
    {
      name: 'open inside open', focus: null, open: ['shop', 'api'],
      nodes: ['web', 'shop', 'api', 'ctrl', 'repo', 'db', 'idp'], frames: [['shop', 0], ['api', 1]],
      edges: ['web->ctrl', 'ctrl->repo', 'repo->db', 'api->db', 'ctrl->idp'],
    },
    {
      name: 'an open leaf is a box', focus: null, open: ['web'],
      nodes: ['web', 'shop', 'idp'], frames: [], edges: ['web->shop', 'shop->idp'],
    },
  ];
  it.each(cases)('$name', ({ focus, open, nodes, frames, edges }) => {
    const s = buildScene(b, h, focus, undefined, 1, [], new Set(open));
    expect(s.nodes.map((n) => n.id).sort()).toEqual([...nodes].sort());
    expect(s.nodes.filter((n) => n.frame).map((n) => [n.id, n.frame?.depth])).toEqual(frames);
    expect(s.edges.map((e) => e.key).sort()).toEqual([...edges].sort());
  });

  it('keeps the neighbours outside the grown frame', () => {
    const s = buildScene(b, h, 'shop', undefined, 1, [], new Set(['api']));
    const rect = (id: string) => s.nodes.find((n) => n.id === id)!.rect;
    const inner = s.nodes.filter((n) => !n.ghost).map((n) => n.rect);
    expect(rect('web').x + rect('web').w).toBeLessThan(Math.min(...inner.map((r) => r.x)));
    expect(rect('idp').x).toBeGreaterThan(Math.max(...inner.map((r) => r.x + r.w)));
  });

  const packets: { name: string; open: string[]; here?: string; inside?: string }[] = [
    { name: 'on the child it is at', open: ['shop', 'api'], here: 'ctrl' },
    { name: 'in the deepest box on screen', open: ['shop'], inside: 'api' },
  ];
  it.each(packets)('the packet: $name', ({ open, here, inside }) => {
    const s = buildScene(b, h, null, frame('arrive', 'ctrl'), 1, [], new Set(open));
    expect(s.nodes.find((n) => n.packet === 'here')?.id).toBe(here);
    expect(s.nodes.find((n) => n.packet === 'inside')?.id).toBe(inside);
  });
});

describe('bus arrows', () => {
  const bus: Board = {
    id: 'bus', name: 'Bus', version: 1, edgeStyle: 'bus',
    elements: [
      { id: 's1', level: 'context', name: 'S1', x: 0, y: 0 },
      { id: 's3', level: 'context', name: 'S3', x: 0, y: 240 },
      { id: 't', level: 'context', name: 'T', x: 400, y: 100 },
    ],
    relations: [{ id: 'a', from: 's1', to: 't' }, { id: 'b', from: 's3', to: 't' }],
  };
  it('share a trunk into the box, are drawn round and edited as bent arrows', () => {
    const s = buildScene(bus, buildHierarchy(bus.elements), null);
    const edge = (from: string) => s.edges.find((e) => e.from === from)!;
    expect(edge('s1').points).toEqual([{ x: 200, y: 48 }, { x: 300, y: 48 }, { x: 300, y: 132 }, { x: 400, y: 132 }]);
    expect(edge('s3').points).toEqual([{ x: 200, y: 288 }, { x: 300, y: 288 }, { x: 300, y: 164 }, { x: 400, y: 164 }]);
    expect(edge('s1').look.round).toBe(true);
    expect(edge('s1').edit?.style).toBe('orthogonal');
  });

  it('an arrow drawn by hand leaves the bus', () => {
    const drawn = { ...bus, relations: [bus.relations[0], { ...bus.relations[1], route: { via: [{ x: 50, y: 120 }] } }] };
    const s = buildScene(drawn, buildHierarchy(drawn.elements), null);
    const s3 = s.edges.find((e) => e.from === 's3')!.points;
    // Through its corner (the boxes' midpoint plus the offset), not the trunk.
    expect(s3).toContainEqual({ x: 350, y: 338 });
    expect(s3.some((p) => p.x === 300)).toBe(false);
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

describe("bird's-eye", () => {
  const s = buildBirdsEyeScene(b, h);
  const node = (id: string) => s.nodes.find((n) => n.id === id)!;

  it('shows every element, ghosts none', () => {
    expect(s.nodes.map((n) => n.id).sort()).toEqual(b.elements.map((e) => e.id).sort());
    expect(s.nodes.some((n) => n.ghost)).toBe(false);
  });

  const frames: { id: string; frame?: { depth: number } }[] = [
    { id: 'shop', frame: { depth: 0 } },
    { id: 'api', frame: { depth: 1 } },
    { id: 'web' },
    { id: 'db' },
    { id: 'ctrl' },
  ];
  it.each(frames)('$id is drawn as $frame', ({ id, frame: f }) => expect(node(id).frame).toEqual(f));

  it('draws every relation between its real endpoints, none rolled up', () => {
    expect(s.edges.map((e) => [e.from, e.to]).sort()).toEqual(b.relations.map((r) => [r.from, r.to]).sort());
    expect(s.edges.every((e) => e.relationIds.length === 1 && !e.external)).toBe(true);
  });

  const labels: { id: string; label: string; async: boolean }[] = [
    { id: 'r-web-ctrl', label: 'calls', async: false },
    { id: 'r-ctrl-repo', label: 'call', async: false },
    { id: 'r-api-db', label: 'sql', async: true },
  ];
  it.each(labels)('edge $id reads $label', ({ id, label, async }) => {
    expect(s.edges.find((e) => e.key === id)).toMatchObject({ label, async });
  });

  it('a self-relation draws nothing', () => {
    const own = { ...b, relations: [{ id: 'loop', from: 'api', to: 'api' }] };
    expect(buildBirdsEyeScene(own, h).edges).toEqual([]);
  });

  const packets: { name: string; f: Frame; progress?: number; here: string; at: string; active?: string }[] = [
    { name: 'arriving deep inside sits on that box', f: frame('arrive', 'ctrl'), here: 'ctrl', at: 'ctrl' },
    { name: 'half way along a send is between the two', f: frame('send', 'ctrl', { to: 'repo', relationId: 'r-ctrl-repo' }), progress: 0.5, here: 'repo', at: 'mid', active: 'r-ctrl-repo' },
    { name: 'early in a send it is still the sender', f: frame('send', 'ctrl', { to: 'repo' }), progress: 0.2, here: 'ctrl', at: 'between' },
  ];
  it.each(packets)('packet: $name', ({ f, progress, here, at, active }) => {
    const sc = buildBirdsEyeScene(b, h, f, progress);
    expect(sc.offscreen).toBeNull();
    expect(sc.nodes.filter((n) => n.packet === 'here').map((n) => n.id)).toEqual([here]);
    const c = (id: string) => { const r = sc.nodes.find((n) => n.id === id)!.rect; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
    if (at === 'mid') {
      const a = c('ctrl'), z = c('repo');
      expect(sc.packet!.pos).toEqual({ x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 });
    } else if (at !== 'between') {
      expect(sc.packet!.pos).toEqual(c(at));
    }
    if (active) expect(sc.edges.filter((e) => e.active).map((e) => e.key)).toEqual([active]);
  });

  it('icon style anchors leaves at their icon, never a frame', () => {
    const sc = buildBirdsEyeScene({ ...b, nodeStyle: 'icon' }, h);
    const e = sc.edges.find((x) => x.key === 'r-api-db')!;
    const api = sc.nodes.find((n) => n.id === 'api')!.rect;
    const onFrame = e.a.x === api.x || e.a.x === api.x + api.w || e.a.y === api.y || e.a.y === api.y + api.h;
    expect(onFrame).toBe(true);
  });

  it('bounds hold every box', () => {
    for (const n of s.nodes) {
      expect(n.rect.x).toBeGreaterThanOrEqual(s.bounds.x);
      expect(n.rect.x + n.rect.w).toBeLessThanOrEqual(s.bounds.x + s.bounds.w);
    }
  });
});

describe('arrow handles', () => {
  const withRoute = (style: Board['edgeStyle'], route?: BoardRoute): Board =>
    ({ ...b, edgeStyle: style, relations: b.relations.map((r) => (r.id === 'r-ctrl-repo' ? { ...r, route } : r)) });
  const builds: { name: string; build: (bd: Board) => ReturnType<typeof buildScene>; key: string }[] = [
    { name: 'at a level', build: (bd) => buildScene(bd, h, 'api'), key: 'ctrl->repo' },
    { name: "in bird's-eye", build: (bd) => buildBirdsEyeScene(bd, h), key: 'r-ctrl-repo' },
  ];
  const cases = builds.flatMap((x) => [
    {
      ...x, style: 'straight' as const, route: undefined,
      check: (e: SceneEdge) => { expect(e.edit!.controls).toEqual(e.points); expect(e.edit!.manual).toBe(false); },
    },
    {
      ...x, style: 'straight' as const, route: { via: [{ x: 30, y: -50 }] },
      check: (e: SceneEdge) => { expect(e.edit!.controls).toEqual(e.points); expect(e.edit!.controls).toHaveLength(3); expect(e.edit!.manual).toBe(true); },
    },
    {
      ...x, style: 'curved' as const, route: { via: [{ x: 30, y: -50 }] },
      check: (e: SceneEdge) => {
        // Ends and the corner, not the sampled curve.
        expect(e.edit!.controls).toEqual([e.points[0], viaOf(routeEdgeOf(e))[0], e.points[e.points.length - 1]]);
      },
    },
    {
      ...x, style: 'orthogonal' as const, route: { from: { side: 'bottom' as const, at: 0.5 } },
      check: (e: SceneEdge) => { expect(e.edit!.controls).toEqual(e.points); expect(e.edit!.pins).toEqual({ from: true, to: false }); },
    },
  ]);
  it.each(cases)('$name, $style: controls match what is drawn', ({ build, key, style, route, check }) => {
    const e = build(withRoute(style, route)).edges.find((x) => x.key === key)!;
    expect(e.edit).toMatchObject({ relationId: 'r-ctrl-repo', style });
    check(e);
  });
  it.each(builds)('$name: bounds take in a corner far outside the boxes, so Fit shows it', ({ build, key }) => {
    const sc = build(withRoute('straight', { via: [{ x: 0, y: 5000 }] }));
    const corner = sc.edges.find((x) => x.key === key)!.points[1];
    expect(corner.y).toBeGreaterThan(Math.max(...sc.nodes.map((n) => n.rect.y + n.rect.h)));
    expect(sc.bounds.y + sc.bounds.h).toBeGreaterThanOrEqual(corner.y);
  });
  it('a rolled-up arrow standing for several relations has no handles', () => {
    const s = buildScene(b, h, 'shop');
    const many = s.edges.filter((e) => e.relationIds.length > 1);
    expect(many.length).toBeGreaterThan(0);
    for (const e of many) expect(e.edit).toBeUndefined();
  });
});

const routeEdgeOf = (e: SceneEdge) => ({ a: e.edit!.a, b: e.edit!.b, route: { via: [{ x: 30, y: -50 }] } });


describe('an arrow with its own look', () => {
  const styled: Board = {
    ...b,
    edgeStyle: 'orthogonal',
    relations: b.relations.map((r) => (r.id === 'r-ctrl-repo' ? { ...r, edgeStyle: 'curved', strokeWidth: 'bold', endHead: 'dot' } : r)),
  };
  it.each([
    { name: 'at a level', build: () => buildScene(styled, buildHierarchy(styled.elements), 'api') },
    { name: "in bird's-eye", build: () => buildBirdsEyeScene(styled, buildHierarchy(styled.elements)) },
  ])('$name: drawn and edited in its own shape', ({ build }) => {
    const e = build().edges.find((x) => x.relationIds.length === 1 && x.relationIds[0] === 'r-ctrl-repo')!;
    expect(e.look).toMatchObject({ width: 'bold', end: 'dot', round: false });
    expect(e.edit!.style).toBe('curved');
    const other = build().edges.find((x) => x.edit && x.relationIds[0] !== 'r-ctrl-repo')!;
    expect(other.edit!.style).toBe('orthogonal');
    // An elbow's corners are drawn round.
    expect(other.look.round).toBe(true);
  });
});

describe('box colours', () => {
  // The board fills components; repo also has its own colours. api holds boxes.
  const catalog: Record<string, string> = { api: 'generic.http-service', ctrl: 'generic.http-service', db: 'generic.postgres', repo: 'generic.redis' };
  const coloured: Board = {
    ...b,
    fillComponents: true,
    elements: b.elements.map((e) => ({ ...e, catalogId: catalog[e.id] ?? e.catalogId, ...(e.id === 'repo' ? { fill: '#a5d8ff', stroke: '#1971c2' } : {}) })),
  };
  const builds: { name: string; build: (bd: Board) => ReturnType<typeof buildScene> }[] = [
    { name: 'at a level', build: (bd) => buildScene(bd, buildHierarchy(bd.elements), 'api') },
    { name: "in bird's-eye", build: (bd) => buildBirdsEyeScene(bd, buildHierarchy(bd.elements)) },
  ];
  it.each(builds)("$name: its own colours, else its component's when it holds no boxes", ({ build }) => {
    const s = build(coloured);
    let filled = 0;
    for (const n of s.nodes) {
      if (n.id === 'repo') expect(n.colors).toEqual({ fill: '#a5d8ff', stroke: '#1971c2' });
      else if (n.hasChildren || !n.entry) expect(n.colors).toBeUndefined();
      else {
        expect(n.colors).toEqual({ fill: KIND_COLORS[n.entry.kind] });
        filled++;
      }
    }
    expect(filled).toBeGreaterThan(0);
  });
  it("bird's-eye: api holds boxes, so its frame is not filled", () => {
    const api = buildBirdsEyeScene(coloured, buildHierarchy(coloured.elements)).nodes.find((n) => n.id === 'api')!;
    expect(api.hasChildren).toBe(true);
    expect(api.entry).toBeDefined();
    expect(api.colors).toBeUndefined();
  });
});
