// Auto arrange on the sample boards: what is handed to ELK (one flat graph
// per level on screen, or one nested graph in bird's-eye), how its answer
// becomes edits, and what real ELK answers — pinned, so moving ELK off the
// main thread or caching its input cannot change where boxes land.
import { describe, expect, it } from 'vitest';
import type { ElkNode } from 'elkjs/lib/elk-api';
import { autoArrangeOps, type RunElk } from '../autoArrange';
import { buildHierarchy, type FocusId } from '../model/hierarchy';
import { sampleBoard, type SampleId } from '../sample';
import { birdsEyeGraph, levelGraphs } from './elkGraph';

const loaded = (id: SampleId) => {
  const board = sampleBoard(id);
  return { board, h: buildHierarchy(board.elements) };
};

/** One level as [parent, origin, children, edges]. */
type Level = [FocusId, { x: number; y: number }, string, string];

const SHOP_KIDS = 'route53,cloudfront,waf,apigw,alb,eks,cognito,redis,rds,sqs,notifier';
const SHOP_EDGES = 'route53>cloudfront,cloudfront>waf,waf>apigw,apigw>alb,alb>eks,eks>cognito,eks>redis,eks>rds,eks>sqs,sqs>notifier';
const AWS_TOP: Level = [null, { x: 0, y: 40 }, 'customer,shop,payments-provider,email', 'customer>shop,shop>payments-provider,shop>email'];

describe('levelGraphs on the samples', () => {
  const cases: { name: string; sample: SampleId; focus: FocusId; open: string[]; want: Level[] }[] = [
    { name: 'AWS top level alone', sample: 'aws', focus: null, open: [], want: [AWS_TOP] },
    {
      name: 'AWS open three deep: one graph per level on screen, parents first', sample: 'aws', focus: null, open: ['shop', 'eks', 'orders'],
      want: [
        AWS_TOP,
        ['shop', { x: 0, y: 0 }, SHOP_KIDS, SHOP_EDGES],
        ['eks', { x: 0, y: 0 }, 'orders,payments', 'orders>payments'],
        ['orders', { x: 0, y: 0 }, 'checkout-handler,order-repo', 'checkout-handler>order-repo'],
      ],
    },
    { name: 'AWS boxes open under a closed one are not laid out', sample: 'aws', focus: null, open: ['eks', 'orders'], want: [AWS_TOP] },
    {
      name: 'AWS inside the system with the cluster open', sample: 'aws', focus: 'shop', open: ['eks'],
      want: [['shop', { x: 0, y: 0 }, SHOP_KIDS, SHOP_EDGES], ['eks', { x: 0, y: 0 }, 'orders,payments', 'orders>payments']],
    },
    {
      name: 'chat down to a level of one box and no arrows', sample: 'chat', focus: 'chat-svc', open: ['send-handler'],
      want: [
        ['chat-svc', { x: 0, y: 0 }, 'send-handler,moderation,history-repo', 'send-handler>moderation,send-handler>history-repo'],
        ['send-handler', { x: 0, y: 0 }, 'validator', ''],
      ],
    },
  ];
  it.each(cases)('$name', ({ sample, focus, open, want }) => {
    const { board, h } = loaded(sample);
    const got = levelGraphs(h, board, focus, new Set(open)).map((g): Level => [
      g.parent, g.origin,
      (g.graph.children ?? []).map((c) => c.id).join(','),
      (g.graph.edges ?? []).map((e) => `${e.sources[0]}>${e.targets[0]}`).join(','),
    ]);
    expect(got).toEqual(want);
  });

  it('sizes each node as the box is stored', () => {
    const { board, h } = loaded('aws');
    const [top] = levelGraphs(h, board, null, new Set());
    expect(top.graph.children?.map((c) => [c.id, c.width, c.height])).toEqual([
      ['customer', 200, 96], ['shop', 240, 110], ['payments-provider', 200, 96], ['email', 200, 96],
    ]);
  });
});

describe('birdsEyeGraph on the samples', () => {
  const cases: { sample: SampleId; top: string[]; edges: number; nested: string[] }[] = [
    { sample: 'aws', top: ['customer', 'shop', 'payments-provider', 'email'], edges: 15, nested: ['shop', 'eks', 'orders'] },
    { sample: 'chat', top: ['sender', 'chat', 'recipient', 'apns'], edges: 14, nested: ['chat', 'chat-svc', 'send-handler'] },
  ];
  it.each(cases)('$sample: every element nested, every relation an edge', ({ sample, top, edges, nested }) => {
    const { board, h } = loaded(sample);
    const g = birdsEyeGraph(h, board);
    expect(g.children?.map((c) => c.id)).toEqual(top);
    expect(g.edges).toHaveLength(edges);
    // Walk down the deepest chain: each is a node holding the next.
    let node: ElkNode | undefined = g;
    for (const id of nested) {
      node = node?.children?.find((c) => c.id === id);
      expect(node?.children?.length, id).toBeGreaterThan(0);
    }
  });
});

describe('autoArrangeOps maps ELK’s answer to edits', () => {
  // A stand-in for ELK: every child in a row 1000 apart, 7 lower each, from
  // (500.4, 300.6) — so the moves to the origin and the rounding both show.
  const row: RunElk = async (g) => ({
    ...g, children: (g.children ?? []).map((c, i) => ({ ...c, x: 500.4 + i * 1000, y: 300.6 + i * 7 })),
  });

  it('levels: each level starts at its own origin', async () => {
    const { board, h } = loaded('aws');
    const ops = await autoArrangeOps(board, h, 'levels', null, new Set(['shop']), row);
    expect(ops.map((o) => (o.type === 'moveElement' ? [o.id, o.x, o.y] : o.type))).toEqual([
      ['customer', 0, 40], ['shop', 1000, 47], ['payments-provider', 2000, 54], ['email', 3000, 61],
      ['route53', 0, 0], ['cloudfront', 1000, 7], ['waf', 2000, 14], ['apigw', 3000, 21], ['alb', 4000, 28],
      ['eks', 5000, 35], ['cognito', 6000, 42], ['redis', 7000, 49], ['rds', 8000, 56], ['sqs', 9000, 63], ['notifier', 10000, 70],
    ]);
  });

  it('bird’s-eye: one setBirdsEye per element and no moves', async () => {
    const { board, h } = loaded('chat');
    const ops = await autoArrangeOps(board, h, 'birdseye', null, new Set(), row);
    expect(ops.every((o) => o.type === 'setBirdsEye')).toBe(true);
    const placed = ops.map((o) => (o.type === 'setBirdsEye' ? [o.id, o.at?.x, o.at?.y] : o.type));
    expect(placed).toHaveLength(17);
    expect(placed.slice(0, 5)).toEqual([
      ['sender', 500, 301], ['chat', 1500, 308], ['alb', 0, 0], ['ws', 0, 0], ['cognito', 0, 0],
    ]);
    // The stand-in places only the top level; a child it left unplaced sits
    // at its frame's corner, never at a negative offset from the padding.
    expect(placed.filter((p) => p[1] === 0 && p[2] === 0)).toHaveLength(13);
  });
});

describe('autoArrangeOps with real ELK on the samples', () => {
  type Placed = [string, number, number];
  const place = (ops: Awaited<ReturnType<typeof autoArrangeOps>>): Placed[] =>
    ops.map((o): Placed => (o.type === 'moveElement' ? [o.id, o.x, o.y] : o.type === 'setBirdsEye' && o.at ? [o.id, o.at.x, o.at.y] : [o.type, 0, 0]));

  const cases: { name: string; sample: SampleId; view: 'levels' | 'birdseye'; open: string[]; want: Placed[] }[] = [
    {
      name: 'AWS top level', sample: 'aws', view: 'levels', open: [],
      want: [['customer', 0, 58], ['shop', 320, 51], ['payments-provider', 680, 40], ['email', 680, 176]],
    },
    {
      name: 'AWS with the system open', sample: 'aws', view: 'levels', open: ['shop'],
      want: [
        ['customer', 0, 58], ['shop', 320, 51], ['payments-provider', 680, 40], ['email', 680, 176],
        ['route53', 0, 33], ['cloudfront', 320, 33], ['waf', 640, 33], ['apigw', 960, 33], ['alb', 1280, 33],
        ['eks', 1600, 26], ['cognito', 1940, 0], ['redis', 1940, 136], ['rds', 1940, 272], ['sqs', 1940, 408], ['notifier', 2260, 408],
      ],
    },
    {
      name: 'chat top level', sample: 'chat', view: 'levels', open: [],
      want: [['sender', 0, 60], ['chat', 320, 60], ['recipient', 960, 60], ['apns', 640, 76]],
    },
    {
      name: 'AWS bird’s-eye, every level at once', sample: 'aws', view: 'birdseye', open: [],
      want: [
        ['customer', 0, 250], ['shop', 325, 0], ['route53', 0, 196], ['cloudfront', 320, 196], ['waf', 640, 196],
        ['apigw', 960, 196], ['alb', 1280, 196], ['eks', 1600, 190], ['orders', 0, 0], ['checkout-handler', 0, 12],
        ['order-repo', 320, 22], ['payments', 685, 65], ['cognito', 2650, 0], ['redis', 2650, 117], ['rds', 2650, 253],
        ['sqs', 2650, 389], ['notifier', 2970, 389], ['payments-provider', 3660, 112], ['email', 3660, 443],
      ],
    },
  ];
  it.each(cases)('$name', async ({ sample, view, open, want }) => {
    const { board, h } = loaded(sample);
    expect(place(await autoArrangeOps(board, h, view, null, new Set(open)))).toEqual(want);
  });
});
