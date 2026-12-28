// The two sample boards are the deepest real boards the app ships: four C4
// levels each (AWS: shop → eks → orders → its handlers; chat: chat →
// chat-svc → send-handler → validator). These tables pin what the levels
// view shows of them — which boxes stand for which elements, and which
// arrows are drawn between them — so a change made for speed cannot quietly
// change the picture. Every expected value is a literal.
import { describe, expect, it } from 'vitest';
import { sampleBoard, type SampleId } from '../sample';
import {
  ancestorsOf, buildHierarchy, childrenOf, externalRepresentative, pathTo, representative, representativeOpen, type FocusId,
} from './hierarchy';
import { rollUp } from './relations';

const loaded = (id: SampleId) => {
  const board = sampleBoard(id);
  return { board, h: buildHierarchy(board.elements) };
};

describe('the samples parse into the expected tree', () => {
  const cases: { sample: SampleId; elements: number; relations: number; roots: string[]; deepest: string; chain: string[] }[] = [
    {
      sample: 'aws', elements: 19, relations: 15,
      roots: ['customer', 'shop', 'payments-provider', 'email'],
      deepest: 'order-repo', chain: ['orders', 'eks', 'shop'],
    },
    {
      sample: 'chat', elements: 17, relations: 14,
      roots: ['sender', 'chat', 'recipient', 'apns'],
      deepest: 'validator', chain: ['send-handler', 'chat-svc', 'chat'],
    },
  ];
  it.each(cases)('$sample', ({ sample, elements, relations, roots, deepest, chain }) => {
    const { board, h } = loaded(sample);
    expect(board.elements).toHaveLength(elements);
    expect(board.relations).toHaveLength(relations);
    expect(childrenOf(h, null).map((e) => e.id)).toEqual(roots);
    expect(ancestorsOf(h, deepest)).toEqual(chain);
    expect(pathTo(h, deepest).map((e) => e.id)).toEqual([...chain].reverse().concat(deepest));
  });

  const children: { sample: SampleId; parent: string; want: string[] }[] = [
    { sample: 'aws', parent: 'shop', want: ['route53', 'cloudfront', 'waf', 'apigw', 'alb', 'eks', 'cognito', 'redis', 'rds', 'sqs', 'notifier'] },
    { sample: 'aws', parent: 'eks', want: ['orders', 'payments'] },
    { sample: 'aws', parent: 'orders', want: ['checkout-handler', 'order-repo'] },
    { sample: 'chat', parent: 'chat', want: ['alb', 'ws', 'cognito', 'chat-svc', 'presence', 'dynamo', 'kafka', 'delivery', 'push'] },
    { sample: 'chat', parent: 'chat-svc', want: ['send-handler', 'moderation', 'history-repo'] },
    { sample: 'chat', parent: 'send-handler', want: ['validator'] },
  ];
  it.each(children)('$sample: children of $parent', ({ sample, parent, want }) => {
    expect(childrenOf(loaded(sample).h, parent).map((e) => e.id)).toEqual(want);
  });
});

describe('which box stands for a deep element', () => {
  const cases: { name: string; id: string; focus: FocusId; open: string[]; rep: string | null; external: string | null }[] = [
    { name: 'a handler at the top is its system', id: 'checkout-handler', focus: null, open: [], rep: 'shop', external: null },
    { name: 'inside the system it is the cluster', id: 'checkout-handler', focus: 'shop', open: [], rep: 'eks', external: null },
    { name: 'the system open in place shows the cluster', id: 'checkout-handler', focus: null, open: ['shop'], rep: 'eks', external: null },
    { name: 'opened all the way down it is itself', id: 'checkout-handler', focus: null, open: ['shop', 'eks', 'orders'], rep: 'checkout-handler', external: null },
    { name: 'an open box under a closed one is not on screen', id: 'checkout-handler', focus: null, open: ['eks', 'orders'], rep: 'shop', external: null },
    { name: 'outside the focus it is a neighbour', id: 'cognito', focus: 'eks', open: [], rep: null, external: 'cognito' },
    { name: 'a root neighbour of a deep focus', id: 'customer', focus: 'orders', open: [], rep: null, external: 'customer' },
    { name: 'the focus itself is neither', id: 'eks', focus: 'eks', open: [], rep: null, external: null },
  ];
  it.each(cases)('$name', ({ id, focus, open, rep, external }) => {
    const { h } = loaded('aws');
    expect(representativeOpen(h, id, focus, new Set(open))).toBe(rep);
    expect(externalRepresentative(h, id, focus)).toBe(external);
    if (!open.length) expect(representative(h, id, focus)).toBe(rep);
  });
});

// Each arrow as `from->to`; `!` marks one drawn to a ghost outside the focus.
const keys = (edges: { key: string; external: boolean }[]) => edges.map((e) => e.key + (e.external ? '!' : ''));

describe('rollUp on the AWS sample: arrows lifted to the boxes on screen', () => {
  const cases: { name: string; focus: FocusId; open: string[]; edges: string[]; externals: string[] }[] = [
    {
      name: 'the top level: every deep relation lifted to the system', focus: null, open: [],
      edges: ['customer->shop', 'shop->payments-provider', 'shop->email'], externals: [],
    },
    {
      name: 'the system open: lifted to the cluster, which stays collapsed', focus: null, open: ['shop'],
      edges: [
        'customer->route53', 'route53->cloudfront', 'cloudfront->waf', 'waf->apigw', 'apigw->alb', 'alb->eks',
        'eks->cognito', 'eks->redis', 'eks->rds', 'eks->payments-provider', 'eks->sqs', 'sqs->notifier', 'notifier->email',
      ],
      externals: [],
    },
    {
      name: 'the cluster open too: lifted to the orders service', focus: null, open: ['shop', 'eks'],
      edges: [
        'customer->route53', 'route53->cloudfront', 'cloudfront->waf', 'waf->apigw', 'apigw->alb', 'alb->eks',
        'orders->cognito', 'orders->redis', 'orders->rds', 'orders->payments', 'payments->payments-provider',
        'orders->sqs', 'sqs->notifier', 'notifier->email',
      ],
      externals: [],
    },
    {
      name: 'open all the way: every arrow at its real ends', focus: null, open: ['shop', 'eks', 'orders'],
      edges: [
        'customer->route53', 'route53->cloudfront', 'cloudfront->waf', 'waf->apigw', 'apigw->alb', 'alb->eks',
        'checkout-handler->cognito', 'checkout-handler->order-repo', 'order-repo->redis', 'order-repo->rds',
        'checkout-handler->payments', 'payments->payments-provider', 'checkout-handler->sqs', 'sqs->notifier', 'notifier->email',
      ],
      externals: [],
    },
    {
      name: 'boxes open under a collapsed one change nothing', focus: null, open: ['eks', 'orders'],
      edges: ['customer->shop', 'shop->payments-provider', 'shop->email'], externals: [],
    },
    {
      name: 'inside the system: the outside world as ghosts', focus: 'shop', open: [],
      edges: [
        'customer->route53!', 'route53->cloudfront', 'cloudfront->waf', 'waf->apigw', 'apigw->alb', 'alb->eks',
        'eks->cognito', 'eks->redis', 'eks->rds', 'eks->payments-provider!', 'eks->sqs', 'sqs->notifier', 'notifier->email!',
      ],
      externals: ['customer', 'payments-provider', 'email'],
    },
    {
      name: 'inside the cluster: its neighbours as ghosts', focus: 'eks', open: [],
      edges: ['orders->cognito!', 'orders->redis!', 'orders->rds!', 'orders->payments', 'payments->payments-provider!', 'orders->sqs!'],
      externals: ['cognito', 'redis', 'rds', 'payments-provider', 'sqs'],
    },
    {
      name: 'inside the cluster with the service open', focus: 'eks', open: ['orders'],
      edges: [
        'checkout-handler->cognito!', 'checkout-handler->order-repo', 'order-repo->redis!', 'order-repo->rds!',
        'checkout-handler->payments', 'payments->payments-provider!', 'checkout-handler->sqs!',
      ],
      externals: ['cognito', 'redis', 'rds', 'payments-provider', 'sqs'],
    },
    {
      name: 'the code level: a sibling service is a ghost too', focus: 'orders', open: [],
      edges: [
        'checkout-handler->cognito!', 'checkout-handler->order-repo', 'order-repo->redis!', 'order-repo->rds!',
        'checkout-handler->payments!', 'checkout-handler->sqs!',
      ],
      externals: ['cognito', 'redis', 'rds', 'payments', 'sqs'],
    },
  ];
  it.each(cases)('$name', ({ focus, open, edges, externals }) => {
    const { board, h } = loaded('aws');
    const got = rollUp(h, board.relations, focus, new Set(open));
    expect(keys(got.edges)).toEqual(edges);
    expect(got.externals).toEqual(externals);
  });
});

describe('rollUp on the chat sample', () => {
  const cases: { name: string; focus: FocusId; open: string[]; edges: string[]; externals: string[] }[] = [
    {
      name: 'the top level', focus: null, open: [],
      edges: ['sender->chat', 'chat->recipient', 'chat->apns', 'apns->recipient'], externals: [],
    },
    {
      name: 'open three deep', focus: null, open: ['chat', 'chat-svc', 'send-handler'],
      edges: [
        'sender->alb', 'alb->ws', 'ws->cognito', 'ws->send-handler', 'send-handler->moderation', 'send-handler->presence',
        'send-handler->history-repo', 'history-repo->dynamo', 'send-handler->kafka', 'kafka->delivery', 'kafka->push',
        'delivery->recipient', 'push->apns', 'apns->recipient',
      ],
      externals: [],
    },
    {
      name: 'inside the service', focus: 'chat-svc', open: [],
      edges: ['ws->send-handler!', 'send-handler->moderation', 'send-handler->presence!', 'send-handler->history-repo', 'history-repo->dynamo!', 'send-handler->kafka!'],
      externals: ['ws', 'presence', 'dynamo', 'kafka'],
    },
    {
      name: 'a relation of the focus itself is not drawn inside it', focus: 'send-handler', open: [],
      edges: [], externals: [],
    },
  ];
  it.each(cases)('$name', ({ focus, open, edges, externals }) => {
    const { board, h } = loaded('chat');
    const got = rollUp(h, board.relations, focus, new Set(open));
    expect(keys(got.edges)).toEqual(edges);
    expect(got.externals).toEqual(externals);
  });

  it('draws the async relations as async arrows', () => {
    const { board, h } = loaded('chat');
    const top = rollUp(h, board.relations, 'chat', new Set());
    expect(top.edges.filter((e) => e.async).map((e) => e.key)).toEqual(['kafka->delivery', 'kafka->push']);
  });
});
