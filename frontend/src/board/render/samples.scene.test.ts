// The scene the levels view draws for the sample boards (render/scene.ts),
// pinned box by box and arrow by arrow: the one data structure both
// renderers paint, rebuilt every animation frame and so the first target of
// any speed-up. Also the selection's highlight on it, hit-testing an arrow,
// and the camera that fits it.
import { describe, expect, it } from 'vitest';
import type { Scope } from '../model/scope';
import { buildHierarchy, type FocusId } from '../model/hierarchy';
import { sampleBoard, type SampleId } from '../sample';
import { fitRect, zoomAt } from './camera';
import { applyHighlight, highlightFor } from './highlight';
import { edgeAt } from './hit';
import { buildBirdsEyeScene, buildScene } from './scene';

const sceneOf = (sample: SampleId, focus: FocusId, open: string[]) => {
  const board = sampleBoard(sample);
  const h = buildHierarchy(board.elements);
  return { h, scene: buildScene(board, h, focus, undefined, 1, [], new Set(open)) };
};

const r1 = (v: number) => Math.round(v * 10) / 10;
/** An arrow as key, its path to 0.1px, and its label. */
type Arrow = [string, number[][], string];
const arrows = (sample: SampleId, focus: FocusId, open: string[]): Arrow[] =>
  sceneOf(sample, focus, open).scene.edges.map((e) => [e.key, e.points.map((p) => [r1(p.x), r1(p.y)]), e.label]);
/** A box as id, ghost, and rect. */
type Box = [string, boolean, number, number, number, number];
const boxes = (sample: SampleId, focus: FocusId, open: string[]): Box[] =>
  sceneOf(sample, focus, open).scene.nodes.map((n) => [n.id, n.ghost, n.rect.x, n.rect.y, n.rect.w, n.rect.h]);

describe('buildScene on the samples: arrows', () => {
  const cases: { name: string; sample: SampleId; focus: FocusId; open: string[]; want: Arrow[] }[] = [
    {
      name: 'AWS top level', sample: 'aws', focus: null, open: [],
      want: [
        ['customer->shop', [[200, 189.8], [360, 192.8]], 'resolves shop.example'],
        ['shop->payments-provider', [[600, 161.2], [760, 116.2]], 'authorize card'],
        ['shop->email', [[600, 230.7], [760, 278.3]], 'send confirmation'],
      ],
    },
    {
      name: 'AWS with the system open in place', sample: 'aws', focus: null, open: ['shop'],
      want: [
        ['customer->route53', [[200, 202.2], [380, 227.8]], 'resolves shop.example'],
        ['route53->cloudfront', [[580, 242], [640, 242]], 'https'],
        ['cloudfront->waf', [[840, 242], [900, 242]], 'https'],
        ['waf->apigw', [[1100, 242], [1160, 242]], 'https'],
        ['apigw->alb', [[1260, 290], [1260, 364]], 'http'],
        ['alb->eks', [[1160, 414.8], [1120, 415.9]], 'http'],
        ['eks->cognito', [[900, 416.1], [840, 414.6]], 'verify token'],
        ['eks->redis', [[900, 452.8], [580, 551.2]], 'price cache'],
        ['eks->rds', [[918.9, 474], [819.5, 534]], 'orders'],
        ['eks->payments-provider', [[1114.7, 364], [1548.6, 136]], 'authorize card'],
        ['eks->sqs', [[1006.6, 474], [1002.9, 534]], 'OrderPlaced'],
        ['sqs->notifier', [[1100, 582], [1160, 582]], 'https'],
        ['notifier->email', [[1360, 615.2], [1540, 674.8]], 'send confirmation'],
      ],
    },
    {
      name: 'AWS inside the system, cluster and service open', sample: 'aws', focus: 'shop', open: ['eks', 'orders'],
      want: [
        ['customer->route53', [[-120, 48], [0, 48]], 'resolves shop.example'],
        ['route53->cloudfront', [[200, 48], [260, 48]], 'https'],
        ['cloudfront->waf', [[460, 48], [520, 48]], 'https'],
        ['waf->apigw', [[720, 48], [1440, 48]], 'https'],
        ['apigw->alb', [[1540, 96], [1540, 170]], 'http'],
        ['alb->eks', [[1440, 230.8], [1400, 235.9]], 'http'],
        ['checkout-handler->cognito', [[560, 290], [460, 254]], 'verify token'],
        ['checkout-handler->order-repo', [[760, 326], [860, 326]], 'call'],
        ['order-repo->redis', [[860, 348.8], [200, 499.2]], 'price cache'],
        ['order-repo->rds', [[860, 358.7], [460, 489.3]], 'orders'],
        ['checkout-handler->payments', [[760, 317.3], [1180, 280.7]], 'charge'],
        ['payments->payments-provider', [[1380, 233.4], [1760, 86.6]], 'authorize card'],
        ['checkout-handler->sqs', [[650.2, 374], [629.8, 474]], 'OrderPlaced'],
        ['sqs->notifier', [[720, 522], [1440, 522]], 'https'],
        ['notifier->email', [[1585.4, 474], [1814.6, 232]], 'send confirmation'],
      ],
    },
    {
      name: 'chat top level', sample: 'chat', focus: null, open: [],
      want: [
        ['sender->chat', [[200, 208], [300, 208]], 'connect wss://chat.example'],
        ['chat->recipient', [[500, 176.8], [620, 139.3]], 'deliver over open socket'],
        ['chat->apns', [[500, 245.5], [620, 290.5]], 'send notification'],
        ['apns->recipient', [[720, 280], [720, 156]], 'notification'],
      ],
    },
    {
      name: 'chat open three deep', sample: 'chat', focus: null, open: ['chat', 'chat-svc', 'send-handler'],
      want: [
        ['sender->alb', [[200, 224.9], [320, 245.1]], 'connect wss://chat.example'],
        ['alb->ws', [[520, 262], [580, 262]], 'ws'],
        ['ws->cognito', [[780, 262], [1180, 262]], 'verify JWT'],
        ['ws->send-handler', [[687.4, 310], [707, 438]], 'SendMessage'],
        ['send-handler->moderation', [[840, 507.1], [900, 499.2]], 'check text'],
        ['send-handler->presence', [[655.8, 608], [456.3, 872]], 'GET presence:bob'],
        ['send-handler->history-repo', [[835, 608], [935.1, 682]], 'save'],
        ['history-repo->dynamo', [[919.2, 778], [760.8, 872]], 'PutItem'],
        ['send-handler->kafka', [[839.9, 608], [1212.3, 872]], 'message.sent'],
        ['kafka->delivery', [[1310.6, 872], [1509.4, 560]], 'subscribe'],
        ['kafka->push', [[1380, 954.6], [1440, 975.4]], 'subscribe'],
        ['delivery->recipient', [[1580.4, 464], [1839.6, 156]], 'deliver over open socket'],
        ['push->apns', [[1640, 1051.2], [1780, 1108.8]], 'send notification'],
        ['apns->recipient', [[1880, 1102], [1880, 156]], 'notification'],
      ],
    },
  ];
  it.each(cases)('$name', ({ sample, focus, open, want }) => {
    expect(arrows(sample, focus, open)).toEqual(want);
  });
});

describe('buildScene with orthogonal arrows, routed round the boxes', () => {
  // The samples draw straight arrows; orthogonal routing is the expensive
  // path (render/route.ts, cached by geometry), so its answer is pinned too.
  it('AWS open three deep', () => {
    const board = { ...sampleBoard('aws'), edgeStyle: 'orthogonal' as const };
    const h = buildHierarchy(board.elements);
    const got = buildScene(board, h, null, undefined, 1, [], new Set(['shop', 'eks', 'orders'])).edges
      .map((e) => [e.key, e.points.map((p) => [r1(p.x), r1(p.y)])]);
    expect(got).toEqual([
      ['customer->route53', [[200, 188], [364, 188], [364, 242], [380, 242]]],
      ['route53->cloudfront', [[580, 242], [640, 242]]],
      ['cloudfront->waf', [[840, 242], [900, 242]]],
      ['waf->apigw', [[1100, 242], [1820, 242]]],
      ['apigw->alb', [[1920, 290], [1920, 364]]],
      ['alb->eks', [[1820, 412], [1796, 412], [1796, 486], [1780, 486]]],
      ['checkout-handler->cognito', [[940, 520], [856, 520], [856, 412], [840, 412]]],
      ['checkout-handler->order-repo', [[1140, 536], [1221.5, 536], [1221.5, 496], [1240, 496]]],
      ['order-repo->redis', [[1240, 544], [1158.5, 544], [1158.5, 657], [596, 657], [596, 716], [580, 716]]],
      ['order-repo->rds', [[1240, 520], [1153.5, 520], [1153.5, 652], [856, 652], [856, 716], [840, 716]]],
      ['checkout-handler->payments', [[1140, 504], [1226.5, 504], [1226.5, 456], [1544, 456], [1544, 466], [1560, 466]]],
      ['payments->payments-provider', [[1760, 466], [1804, 466], [1804, 88], [2200, 88]]],
      ['checkout-handler->sqs', [[1040, 568], [1040, 647], [1000, 647], [1000, 668]]],
      ['sqs->notifier', [[1100, 716], [1820, 716]]],
      ['notifier->email', [[2020, 716], [2184, 716], [2184, 842], [2200, 842]]],
    ]);
  });
});

describe('buildScene on the samples: boxes and bounds', () => {
  it('AWS inside the system with two boxes open: frames, children and ghosts', () => {
    expect(boxes('aws', 'shop', ['eks', 'orders'])).toEqual([
      ['route53', false, 0, 0, 200, 96], ['cloudfront', false, 260, 0, 200, 96], ['waf', false, 520, 0, 200, 96],
      ['apigw', false, 1440, 0, 200, 96], ['alb', false, 1440, 170, 200, 96], ['eks', false, 520, 170, 880, 244],
      ['orders', false, 540, 224, 540, 170], ['checkout-handler', false, 560, 278, 200, 96], ['order-repo', false, 860, 278, 200, 96],
      ['payments', false, 1180, 224, 200, 96], ['cognito', false, 260, 170, 200, 96], ['redis', false, 0, 474, 200, 96],
      ['rds', false, 260, 474, 200, 96], ['sqs', false, 520, 474, 200, 96], ['notifier', false, 1440, 474, 200, 96],
      ['customer', true, -320, 0, 200, 96], ['payments-provider', true, 1760, 0, 200, 96], ['email', true, 1760, 136, 200, 96],
    ]);
  });

  const bounds: { name: string; sample: SampleId; focus: FocusId; open: string[]; want: { x: number; y: number; w: number; h: number } }[] = [
    { name: 'AWS top', sample: 'aws', focus: null, open: [], want: { x: 0, y: 40, w: 960, h: 316 } },
    { name: 'AWS system open', sample: 'aws', focus: null, open: ['shop'], want: { x: 0, y: 40, w: 1740, h: 716 } },
    { name: 'AWS inside, two open, ghosts on the left', sample: 'aws', focus: 'shop', open: ['eks', 'orders'], want: { x: -320, y: 0, w: 2280, h: 570 } },
    { name: 'chat top', sample: 'chat', focus: null, open: [], want: { x: 0, y: 60, w: 820, h: 316 } },
    { name: 'chat three deep', sample: 'chat', focus: null, open: ['chat', 'chat-svc', 'send-handler'], want: { x: 0, y: 60, w: 1980, h: 1138 } },
  ];
  it.each(bounds)('bounds: $name', ({ sample, focus, open, want }) => {
    expect(sceneOf(sample, focus, open).scene.bounds).toEqual(want);
  });

  it('bird’s-eye of the AWS sample: every element and relation at once', () => {
    const board = sampleBoard('aws');
    const sc = buildBirdsEyeScene(board, buildHierarchy(board.elements));
    expect([sc.nodes.length, sc.edges.length]).toEqual([19, 15]);
    expect(sc.bounds).toEqual({ x: 0, y: 0, w: 1520, h: 862 });
  });

  it('building the same scene twice gives the same scene', () => {
    expect(sceneOf('chat', null, ['chat', 'chat-svc']).scene).toEqual(sceneOf('chat', null, ['chat', 'chat-svc']).scene);
  });
});

describe('selection on the AWS sample with the system open', () => {
  const cases: { name: string; sel: Scope; edges: string[] | null; nodes?: string[] }[] = [
    {
      name: 'a collapsed box lights every arrow lifted to it', sel: { kind: 'element', id: 'eks' },
      edges: ['alb->eks', 'eks->cognito', 'eks->redis', 'eks->rds', 'eks->payments-provider', 'eks->sqs'],
      nodes: ['eks', 'alb', 'cognito', 'redis', 'rds', 'payments-provider', 'sqs'],
    },
    {
      name: 'an open frame lights every arrow inside it',
      sel: { kind: 'element', id: 'shop' },
      edges: [
        'customer->route53', 'route53->cloudfront', 'cloudfront->waf', 'waf->apigw', 'apigw->alb', 'alb->eks', 'eks->cognito',
        'eks->redis', 'eks->rds', 'eks->payments-provider', 'eks->sqs', 'sqs->notifier', 'notifier->email',
      ],
      nodes: ['shop', 'customer', 'route53', 'cloudfront', 'waf', 'apigw', 'alb', 'eks', 'cognito', 'redis', 'rds', 'payments-provider', 'sqs', 'notifier', 'email'],
    },
    {
      name: 'a deep relation lights the arrow it was lifted into', sel: { kind: 'relation', id: 'r-handler-sqs' },
      edges: ['eks->sqs'], nodes: ['eks', 'sqs'],
    },
    { name: 'a box not on screen lights nothing', sel: { kind: 'element', id: 'checkout-handler' }, edges: null },
    { name: 'a relation swallowed by a collapsed box lights nothing', sel: { kind: 'relation', id: 'r-handler-repo' }, edges: null },
    { name: 'the board is not a highlight', sel: { kind: 'board' }, edges: null },
  ];
  it.each(cases)('$name', ({ sel, edges, nodes }) => {
    const { h, scene } = sceneOf('aws', null, ['shop']);
    const hl = highlightFor(scene, h, sel);
    expect(hl && [...hl.edges]).toEqual(edges);
    if (nodes) expect(hl && [...hl.nodes]).toEqual(nodes);
  });

  it('applyHighlight dims every box off the arrow, never a frame', () => {
    const { h, scene } = sceneOf('aws', null, ['shop']);
    const lit = applyHighlight(scene, highlightFor(scene, h, { kind: 'relation', id: 'r-waf-apigw' }));
    expect(lit.nodes.filter((n) => n.dim).map((n) => n.id)).toEqual([
      'customer', 'route53', 'cloudfront', 'alb', 'eks', 'cognito', 'redis', 'rds', 'sqs', 'notifier', 'payments-provider', 'email',
    ]);
    expect(lit.nodes.filter((n) => n.linked).map((n) => n.id)).toEqual(['waf', 'apigw']);
    expect(lit.edges.map((e) => e.emphasis).lastIndexOf('focus')).toBe(12);
    expect(lit.edges.filter((e) => e.emphasis === 'focus').map((e) => e.key)).toEqual(['waf->apigw']);
  });

  const hits: { name: string; p: { x: number; y: number }; want: string | null }[] = [
    { name: 'on a horizontal arrow', p: { x: 1130, y: 242 }, want: 'waf->apigw' },
    { name: 'on a vertical arrow', p: { x: 1260, y: 330 }, want: 'apigw->alb' },
    { name: 'off every arrow', p: { x: 300, y: 600 }, want: null },
  ];
  it.each(hits)('edgeAt: $name', ({ p, want }) => {
    expect(edgeAt(sceneOf('aws', null, ['shop']).scene, p, 8)?.key ?? null).toBe(want);
  });
});

describe('the camera on the sample scenes', () => {
  const fits: { name: string; bounds: { x: number; y: number; w: number; h: number }; want: { k: number; tx: number; ty: number } }[] = [
    { name: 'AWS top level fills the width', bounds: { x: 0, y: 40, w: 960, h: 316 }, want: { k: 1.15, tx: 48, ty: 172.3 } },
    { name: 'AWS with the system open zooms out', bounds: { x: 0, y: 40, w: 1740, h: 716 }, want: { k: 0.6344827586, tx: 48, ty: 147.4758620690 } },
  ];
  it.each(fits)('fitRect into 1200×800: $name', ({ bounds, want }) => {
    const c = fitRect(bounds, { w: 1200, h: 800 });
    expect(c.k).toBeCloseTo(want.k, 9);
    expect(c.tx).toBeCloseTo(want.tx, 9);
    expect(c.ty).toBeCloseTo(want.ty, 9);
  });

  it('a wheel notch in (deltaY -100) zooms by e^0.15 about the cursor', () => {
    const c = zoomAt({ tx: 40, ty: 25, k: 1 }, { x: 100, y: 100 }, Math.exp(0.15));
    expect(c.k).toBeCloseTo(1.161834242728283, 12);
    expect(c.tx).toBeCloseTo(30.289945436303015, 12);
    expect(c.ty).toBeCloseTo(12.862431795378768, 12);
  });
});
