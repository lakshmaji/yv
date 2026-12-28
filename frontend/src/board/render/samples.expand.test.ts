// Expanding boxes in place on the sample boards (render/expand.ts): where
// every box is drawn for each set of open boxes, pinned as literals. The
// geometry is the contract a faster layout has to keep: frames round their
// children, neighbours pushed right and down by exactly the growth, nothing
// moved left or up, and stored x/y untouched.
import { describe, expect, it } from 'vitest';
import { buildHierarchy, parentOf, type FocusId } from '../model/hierarchy';
import { createOpenBoxes } from '../openBoxes';
import { sampleBoard, type SampleId } from '../sample';
import { layoutOpen, levelPoint } from './expand';

/** x, y, w, h, and the frame depth (-1: drawn as a box, not a frame). */
type Drawn = [number, number, number, number, number];

const drawn = (sample: SampleId, focus: FocusId, open: string[]) => {
  const board = sampleBoard(sample);
  const h = buildHierarchy(board.elements);
  const layout = layoutOpen(h, focus, new Set(open));
  const rects = Object.fromEntries(layout.boxes.map((b): [string, Drawn] => [b.id, [b.rect.x, b.rect.y, b.rect.w, b.rect.h, b.frame?.depth ?? -1]]));
  return { h, layout, rects };
};

describe('layoutOpen on the samples', () => {
  const cases: { name: string; sample: SampleId; focus: FocusId; open: string[]; want: Record<string, Drawn> }[] = [
    {
      name: 'AWS, nothing open: every box where it is stored', sample: 'aws', focus: null, open: [],
      want: {
        customer: [0, 140, 200, 96, -1], shop: [360, 140, 240, 110, -1],
        'payments-provider': [760, 40, 200, 96, -1], email: [760, 260, 200, 96, -1],
      },
    },
    {
      name: 'AWS, the system open: its eleven boxes framed, the right column pushed', sample: 'aws', focus: null, open: ['shop'],
      want: {
        customer: [0, 140, 200, 96, -1], shop: [360, 140, 1020, 510, 0],
        route53: [380, 194, 200, 96, -1], cloudfront: [640, 194, 200, 96, -1], waf: [900, 194, 200, 96, -1],
        apigw: [1160, 194, 200, 96, -1], alb: [1160, 364, 200, 96, -1], eks: [900, 364, 220, 110, -1],
        cognito: [640, 364, 200, 96, -1], redis: [380, 534, 200, 96, -1], rds: [640, 534, 200, 96, -1],
        sqs: [900, 534, 200, 96, -1], notifier: [1160, 534, 200, 96, -1],
        'payments-provider': [1540, 40, 200, 96, -1], email: [1540, 660, 200, 96, -1],
      },
    },
    {
      name: 'AWS, open three deep: frames nest by depth and push at every level', sample: 'aws', focus: null, open: ['shop', 'eks', 'orders'],
      want: {
        customer: [0, 140, 200, 96, -1], shop: [360, 140, 1680, 644, 0],
        route53: [380, 194, 200, 96, -1], cloudfront: [640, 194, 200, 96, -1], waf: [900, 194, 200, 96, -1],
        apigw: [1820, 194, 200, 96, -1], alb: [1820, 364, 200, 96, -1],
        eks: [900, 364, 880, 244, 1], orders: [920, 418, 540, 170, 2],
        'checkout-handler': [940, 472, 200, 96, -1], 'order-repo': [1240, 472, 200, 96, -1], payments: [1560, 418, 200, 96, -1],
        cognito: [640, 364, 200, 96, -1], redis: [380, 668, 200, 96, -1], rds: [640, 668, 200, 96, -1],
        sqs: [900, 668, 200, 96, -1], notifier: [1820, 668, 200, 96, -1],
        'payments-provider': [2200, 40, 200, 96, -1], email: [2200, 794, 200, 96, -1],
      },
    },
    {
      name: 'AWS, open boxes under a closed one change nothing', sample: 'aws', focus: null, open: ['eks', 'orders'],
      want: {
        customer: [0, 140, 200, 96, -1], shop: [360, 140, 240, 110, -1],
        'payments-provider': [760, 40, 200, 96, -1], email: [760, 260, 200, 96, -1],
      },
    },
    {
      name: 'AWS, inside the cluster with the service open', sample: 'aws', focus: 'eks', open: ['orders'],
      want: {
        orders: [0, 0, 540, 170, 0], 'checkout-handler': [20, 54, 200, 96, -1],
        'order-repo': [320, 54, 200, 96, -1], payments: [640, 0, 200, 96, -1],
      },
    },
    {
      name: 'chat, open three deep down to the validator', sample: 'chat', focus: null, open: ['chat', 'chat-svc', 'send-handler'],
      want: {
        sender: [0, 160, 200, 96, -1], chat: [300, 160, 1360, 918, 0],
        alb: [320, 214, 200, 96, -1], ws: [580, 214, 200, 96, -1], cognito: [1180, 214, 200, 96, -1],
        'chat-svc': [580, 384, 540, 414, 1], 'send-handler': [600, 438, 240, 170, 2], validator: [620, 492, 200, 96, -1],
        moderation: [900, 438, 200, 96, -1], 'history-repo': [900, 682, 200, 96, -1],
        presence: [320, 872, 200, 96, -1], dynamo: [580, 872, 200, 96, -1], kafka: [1180, 872, 200, 96, -1],
        delivery: [1440, 464, 200, 96, -1], push: [1440, 962, 200, 96, -1],
        recipient: [1780, 60, 200, 96, -1], apns: [1780, 1102, 200, 96, -1],
      },
    },
    {
      name: 'chat, inside the service with one box open', sample: 'chat', focus: 'chat-svc', open: ['send-handler'],
      want: {
        'send-handler': [0, 0, 240, 170, 0], validator: [20, 54, 200, 96, -1],
        moderation: [300, 0, 200, 96, -1], 'history-repo': [300, 244, 200, 96, -1],
      },
    },
  ];
  it.each(cases)('$name', ({ sample, focus, open, want }) => {
    expect(drawn(sample, focus, open).rects).toEqual(want);
  });

  it('draws parents before their children, in the order of the board', () => {
    expect(drawn('aws', 'shop', ['eks', 'orders']).layout.boxes.map((b) => b.id)).toEqual([
      'route53', 'cloudfront', 'waf', 'apigw', 'alb', 'eks', 'orders', 'checkout-handler', 'order-repo', 'payments',
      'cognito', 'redis', 'rds', 'sqs', 'notifier',
    ]);
  });

  const states: { sample: SampleId; focus: FocusId; open: string[] }[] = [
    { sample: 'aws', focus: null, open: ['shop'] },
    { sample: 'aws', focus: null, open: ['shop', 'eks', 'orders'] },
    { sample: 'aws', focus: 'shop', open: ['eks'] },
    { sample: 'chat', focus: null, open: ['chat', 'chat-svc', 'send-handler'] },
  ];
  it.each(states)('$sample $focus $open: every box keeps its stored x/y as its offset', ({ sample, focus, open }) => {
    const board = sampleBoard(sample);
    const { layout } = drawn(sample, focus, open);
    for (const b of layout.boxes) {
      const e = board.elements.find((x) => x.id === b.id);
      expect(b.offset, b.id).toEqual({ x: e?.x, y: e?.y });
    }
  });

  it.each(states)('$sample $focus $open: a point on a box maps back to its level and stored x/y', ({ sample, focus, open }) => {
    const { h, layout } = drawn(sample, focus, open);
    for (const b of layout.boxes.filter((x) => !x.frame)) {
      expect(levelPoint(layout, { x: b.rect.x + 1, y: b.rect.y + 1 }), b.id).toEqual({
        parentId: parentOf(h, b.id), at: { x: b.offset.x + 1, y: b.offset.y + 1 },
      });
    }
  });
});

describe('createOpenBoxes', () => {
  const cases: { name: string; steps: (string | 'clear')[]; want: string[] }[] = [
    { name: 'starts with nothing open', steps: [], want: [] },
    { name: 'a toggle opens', steps: ['shop'], want: ['shop'] },
    { name: 'a second toggle closes', steps: ['shop', 'shop'], want: [] },
    { name: 'several boxes stay open at once', steps: ['shop', 'eks', 'orders'], want: ['shop', 'eks', 'orders'] },
    { name: 'closing a box leaves the boxes inside it open', steps: ['shop', 'eks', 'shop'], want: ['eks'] },
    { name: 'opening it again brings the same picture back', steps: ['shop', 'eks', 'shop', 'shop'], want: ['eks', 'shop'] },
    { name: 'clear closes every box', steps: ['shop', 'eks', 'clear'], want: [] },
  ];
  it.each(cases)('$name', ({ steps, want }) => {
    const boxes = createOpenBoxes();
    for (const s of steps) {
      if (s === 'clear') boxes.clear();
      else boxes.toggle(s);
    }
    expect([...boxes.open()]).toEqual(want);
  });

  it('every change is a new set, so a memo reading it reruns', () => {
    const boxes = createOpenBoxes();
    const before = boxes.open();
    boxes.toggle('shop');
    expect(boxes.open()).not.toBe(before);
    expect([...before]).toEqual([]);
  });
});
