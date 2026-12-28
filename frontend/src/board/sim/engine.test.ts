import { describe, expect, it } from 'vitest';
import type { Board, BoardElement, BoardRelation, Transform, Workflow } from '../../types';
import { byTime, simulate, type SimOptions } from './engine';
import { functionEvaluator } from './evaluator';
import { getEntry } from '../catalog/registry';
import type { Frame, Trace } from './trace';

// ── builders ──────────────────────────────────────────────────────────────

// Catalog defaults are copied onto an element when it is placed (that is
// what lets a user edit them), so the builder does the same.
const el = (id: string, extra: Partial<BoardElement> = {}): BoardElement => {
  const defaults = (getEntry(extra.catalogId)?.defaults ?? []).map((d, i) => ({ id: `${id}-default-${i}`, ...structuredClone(d) }));
  const transforms = [...defaults, ...(extra.transforms ?? [])];
  return { id, level: 'container', name: id, ...extra, transforms: transforms.length ? transforms : undefined };
};
const rel = (from: string, to: string, extra: Partial<BoardRelation> = {}): BoardRelation => ({ id: `${from}-${to}`, from, to, ...extra });
const tf = (id: string, t: Omit<Transform, 'id'>): Transform => ({ id, ...t });

function board(elements: BoardElement[], relations: BoardRelation[], extra: Partial<Board> = {}): Board {
  return { id: 'b', name: 'B', version: 1, elements, relations, ...extra };
}
const wf = (entry: string, extra: Partial<Workflow> = {}): Workflow => ({
  id: 'w', name: 'W', entry, seed: 1, request: { headers: { authorization: 'Bearer t' }, body: { sku: 1 } }, ...extra,
});
const run = (b: Board, w: Workflow, o: Partial<SimOptions> = {}) => simulate(b, w, { evaluator: functionEvaluator(), ...o });

const sends = (t: Trace, lane = 0) => t.frames.filter((f) => f.kind === 'send' && f.lane === lane).map((f) => f.to);
const kinds = (t: Trace) => t.frames.map((f) => f.kind);
const errors = (t: Trace) => t.frames.filter((f) => f.error).map((f) => f.message);

// ── tests ─────────────────────────────────────────────────────────────────

describe('a linear request', () => {
  const b = board([el('client'), el('alb', { catalogId: 'aws.alb' }), el('api'), el('db', { catalogId: 'aws.rds' })],
    [rel('client', 'alb'), rel('alb', 'api'), rel('api', 'db')]);
  const t = run(b, wf('client'));

  it('visits each hop in order and comes back', () => {
    expect(sends(t)).toEqual(['alb', 'api', 'db']);
    expect(t.frames.filter((f) => f.kind === 'return').map((f) => f.at)).toEqual(['db', 'api', 'alb']);
    expect(t.outcome.status).toBe(200);
    expect(kinds(t)[0]).toBe('start');
    expect(kinds(t).at(-1)).toBe('end');
  });

  it('numbers frames and keeps time moving forward', () => {
    t.frames.forEach((f, i) => expect(f.index).toBe(i));
    for (let i = 1; i < t.frames.length; i++) expect(t.frames[i].t).toBeGreaterThanOrEqual(t.frames[i - 1].t);
    expect(t.outcome.durationMs).toBeGreaterThan(0);
  });

  it('runs catalog default transforms (ALB adds x-forwarded-for)', () => {
    const atApi = t.frames.find((f) => f.kind === 'arrive' && f.at === 'api')!;
    expect(atApi.packet.headers!['x-forwarded-for']).toBeDefined();
  });

  it('frames are snapshots, not shared references', () => {
    t.frames[0].packet.headers!.mutated = 'x';
    expect(t.frames[1].packet.headers!.mutated).toBeUndefined();
  });
});

describe('determinism', () => {
  const b = board([el('api'), el('cache', { catalogId: 'aws.elasticache' })], [rel('api', 'cache')]);
  it('same seed, same trace', () => {
    expect(run(b, wf('api', { seed: 42 }))).toEqual(run(b, wf('api', { seed: 42 })));
  });
  it('different seeds can differ', () => {
    const hits = new Set(Array.from({ length: 20 }, (_, s) =>
      run(b, wf('api', { seed: s + 1 })).frames.find((f) => f.kind === 'return')!.packet.meta!.cacheHit));
    expect(hits).toEqual(new Set([true, false]));
  });
});

describe('cache then database, skipping the database on a hit', () => {
  const build = (hitRate: number) => board(
    [el('api'), el('cache', { transforms: [tf('c', { ops: [{ op: 'cacheLookup', args: { hitRate } }] })] }), el('db')],
    [rel('api', 'cache'), rel('api', 'db', { transforms: [tf('skip-db', { when: 'meta.cacheHit', ops: [{ op: 'skip' }] })] })],
  );
  const cases = [
    { name: 'hit', hitRate: 1, want: ['cache'] },
    { name: 'miss', hitRate: 0, want: ['cache', 'db'] },
  ];
  it.each(cases)('$name', ({ hitRate, want }) => {
    expect(sends(run(build(hitRate), wf('api')))).toEqual(want);
  });
});

describe('auth', () => {
  const b = board([el('api'), el('idp', { catalogId: 'aws.cognito' }), el('db')], [rel('api', 'idp'), rel('api', 'db')]);
  const cases: { name: string; headers: Record<string, string>; status: number; db: boolean }[] = [
    { name: 'with a token', headers: { authorization: 'Bearer x' }, status: 200, db: true },
    { name: 'without a token', headers: {}, status: 401, db: false },
  ];
  it.each(cases)('$name', ({ headers, status, db }) => {
    const t = run(b, wf('api', { request: { headers } }));
    expect(t.outcome.status).toBe(status);
    expect(sends(t).includes('db')).toBe(db);
    if (!db) expect(errors(t)).toContain('missing authorization');
  });
});

describe('async delivery', () => {
  const cases: { name: string; b: Board; lanes: number; status: number }[] = [
    {
      name: 'queue: one consumer of two gets it',
      b: board([el('api'), el('sqs', { catalogId: 'aws.sqs' }), el('w1'), el('w2')], [rel('api', 'sqs'), rel('sqs', 'w1'), rel('sqs', 'w2')]),
      lanes: 2, status: 200,
    },
    {
      name: 'topic: every subscriber gets it',
      b: board([el('api'), el('sns', { catalogId: 'aws.sns' }), el('a'), el('b'), el('c')],
        [rel('api', 'sns'), rel('sns', 'a'), rel('sns', 'b'), rel('sns', 'c')]),
      lanes: 4, status: 200,
    },
    {
      name: 'async relation',
      b: board([el('api'), el('audit')], [rel('api', 'audit', { mode: 'async' })]),
      lanes: 2, status: 200,
    },
  ];
  it.each(cases)('$name', ({ b, lanes, status }) => {
    const t = run(b, wf('api'));
    expect(t.lanes).toHaveLength(lanes);
    expect(t.outcome.status).toBe(status);
    // A lane's first step comes after the frame that started it.
    for (const lane of t.lanes.slice(1)) {
      const started = t.frames.findIndex((f) => f.kind === 'enqueue' && f.packet.lane === lane.id);
      const first = t.frames.findIndex((f) => f.lane === lane.id);
      expect(started).toBeGreaterThanOrEqual(0);
      expect(first).toBeGreaterThan(started);
      expect(lane.kind).toBe('async');
      expect(lane.parent).toBe(0);
      expect(t.frames.some((f) => f.lane === lane.id && f.kind === 'end')).toBe(true);
    }
  });

  it('the queue answers 202 to its caller', () => {
    const b = board([el('api'), el('sqs', { catalogId: 'aws.sqs' }), el('w')], [rel('api', 'sqs'), rel('sqs', 'w')]);
    const ret = run(b, wf('api')).frames.find((f) => f.kind === 'return' && f.at === 'sqs')!;
    expect(ret.packet.status).toBe(202);
  });
});

describe('consumer groups on a fan-out', () => {
  // The topic's subscribers: id → group ('' for none).
  const topic = (subs: Record<string, string>) =>
    board([el('api'), el('bus', { catalogId: 'aws.sns' }), ...Object.keys(subs).map((id) => el(id))],
      [rel('api', 'bus'), ...Object.entries(subs).map(([id, group]) => rel('bus', id, group ? { group } : {}))]);
  const delivered = (t: Trace) =>
    t.frames.filter((f) => f.kind === 'enqueue' && f.at === 'bus').map((f) => f.to!).sort();

  const cases: { name: string; subs: Record<string, string>; count: number; always: string[]; oneOf: string[][] }[] = [
    { name: 'no groups: every subscriber', subs: { a: '', b: '', c: '' }, count: 3, always: ['a', 'b', 'c'], oneOf: [] },
    { name: 'one group: one member', subs: { a: 'billing', b: 'billing' }, count: 1, always: [], oneOf: [['a', 'b']] },
    { name: 'two groups: one member of each', subs: { a: 'billing', b: 'billing', c: 'email', d: 'email' }, count: 2, always: [], oneOf: [['a', 'b'], ['c', 'd']] },
    { name: 'mixed: ungrouped plus one of the group', subs: { audit: '', a: 'billing', b: 'billing', c: 'billing' }, count: 2, always: ['audit'], oneOf: [['a', 'b', 'c']] },
    { name: 'a group of one always gets it', subs: { a: 'solo', b: '' }, count: 2, always: ['a', 'b'], oneOf: [] },
  ];
  it.each(cases)('$name', ({ subs, count, always, oneOf }) => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const t = run(topic(subs), wf('api', { seed }));
      const got = delivered(t);
      expect(got).toHaveLength(count);
      expect(t.lanes).toHaveLength(count + 1);
      for (const id of always) expect(got).toContain(id);
      for (const members of oneOf) expect(got.filter((id) => members.includes(id))).toHaveLength(1);
    }
  });

  it('members of a group take turns across seeds', () => {
    const subs = { a: 'billing', b: 'billing' };
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((seed) => delivered(run(topic(subs), wf('api', { seed })))));
    expect([...seen].sort()).toEqual(['a', 'b']);
  });

  // Pinned picks: grouping must not change which member a seed lands on,
  // or a saved replay would play differently after an upgrade.
  const picks: { seed: number; want: string[] }[] = [
    { seed: 1, want: ['audit', 'b', 'x'] },
    { seed: 5, want: ['audit', 'c', 'y'] },
    { seed: 7, want: ['a', 'audit', 'x'] },
    { seed: 8, want: ['a', 'audit', 'y'] },
  ];
  it.each(picks)('seed $seed picks $want', ({ seed, want }) => {
    const subs = { audit: '', a: 'billing', x: 'email', b: 'billing', y: 'email', c: 'billing' };
    expect(delivered(run(topic(subs), wf('api', { seed })))).toEqual(want);
  });

  it('a queue ignores groups: still one consumer', () => {
    const b = board([el('api'), el('q', { catalogId: 'aws.sqs' }), el('a'), el('b')],
      [rel('api', 'q'), rel('q', 'a', { group: 'x' }), rel('q', 'b', { group: 'y' })]);
    expect(run(b, wf('api')).lanes).toHaveLength(2);
  });
});

describe("a transform on a queue's or topic's arrow", () => {
  // A topic with two subscribers, the transform on the arrow to the first.
  const topic = (transform: Transform) => board(
    [el('api'), el('bus', { catalogId: 'aws.sns' }), el('a'), el('b')],
    [rel('api', 'bus'), rel('bus', 'a', { transforms: [transform] }), rel('bus', 'b')]);
  const arrival = (t: Trace, at: string) => t.frames.find((f) => f.kind === 'arrive' && f.at === at);

  const cases: { name: string; t: Transform; check: (t: Trace) => void }[] = [
    {
      name: 'a skip keeps the message from that subscriber',
      t: tf('f', { when: 'body.sku === 1', ops: [{ op: 'skip' }] }),
      check: (t) => {
        expect(arrival(t, 'a')).toBeUndefined();
        expect(arrival(t, 'b')).toBeDefined();
        expect(t.lanes).toHaveLength(2);
        expect(t.frames.find((f) => f.kind === 'respond' && f.at === 'bus')!.message).toBe('published to 1');
      },
    },
    {
      name: 'what it changes reaches that subscriber only',
      t: tf('h', { ops: [{ op: 'setHeader', args: { name: 'x-a', value: '1' } }] }),
      check: (t) => {
        expect(arrival(t, 'a')!.packet.headers!['x-a']).toBe('1');
        expect(arrival(t, 'b')!.packet.headers!['x-a']).toBeUndefined();
      },
    },
    {
      name: 'a delay holds back that delivery, not the publisher',
      t: tf('d', { ops: [{ op: 'delay', args: { ms: 500 } }] }),
      check: (t) => {
        expect(arrival(t, 'a')!.t - arrival(t, 'b')!.t).toBe(500);
        expect(t.outcome.durationMs).toBeLessThan(500);
      },
    },
    {
      name: 'a fail loses that delivery and the publisher is still accepted',
      t: tf('x', { ops: [{ op: 'fail', args: { status: 503, message: 'endpoint down' } }] }),
      check: (t) => {
        expect(arrival(t, 'a')).toBeUndefined();
        expect(t.outcome.status).toBe(200);
        expect(errors(t)).toEqual(['endpoint down', 'lane 1 done (503)']);
      },
    },
  ];
  it.each(cases)('$name', ({ t, check }) => check(run(topic(t), wf('api'))));

  it('runs on a queue too', () => {
    const b = board([el('api'), el('q', { catalogId: 'aws.sqs' }), el('w')],
      [rel('api', 'q'), rel('q', 'w', { transforms: [tf('f', { ops: [{ op: 'skip' }] })] })]);
    expect(run(b, wf('api')).lanes).toHaveLength(1);
  });
});

describe('lanes replay in simulated-time order', () => {
  // A NATS subject with three slow subscribers, published from an API that
  // then spends 12 ms in its database: the request and all three consumers
  // are busy at the same time.
  const b = board(
    [el('api'), el('bus', { catalogId: 'generic.nats' }), el('db', { catalogId: 'generic.postgres' }),
      el('a', { catalogId: 'generic.worker' }), el('b', { catalogId: 'generic.worker' }), el('c', { catalogId: 'generic.worker' })],
    [rel('api', 'bus'), rel('api', 'db'), rel('bus', 'a'), rel('bus', 'b'), rel('bus', 'c')]);
  const traces: { name: string; t: Trace }[] = [
    { name: 'fan-out with a slow request', t: run(b, wf('api')) },
    { name: 'another seed', t: run(b, wf('api', { seed: 9 })) },
    { name: 'queue', t: run(board([el('api'), el('q', { catalogId: 'aws.sqs' }), el('w')], [rel('api', 'q'), rel('q', 'w')]), wf('api')) },
  ];

  it.each(traces)('$name: time never goes backwards and frames are numbered in order', ({ t }) => {
    t.frames.forEach((f, i) => expect(f.index).toBe(i));
    for (let i = 1; i < t.frames.length; i++) expect(t.frames[i].t).toBeGreaterThanOrEqual(t.frames[i - 1].t);
  });

  it.each(traces)('$name: each lane still reads start to finish', ({ t }) => {
    for (const lane of t.lanes) {
      const own = t.frames.filter((f) => f.lane === lane.id);
      expect(own.at(-1)!.kind).toBe('end');
      expect(own.filter((f) => f.kind === 'end')).toHaveLength(1);
    }
  });

  it('consumers interleave with each other and with the request', () => {
    const t = traces[0].t;
    const order = t.frames.map((f) => f.lane);
    // Lane 1's last frame comes after lane 2's first: they overlap.
    expect(order.lastIndexOf(1)).toBeGreaterThan(order.indexOf(2));
    // The request is still at the database while consumers have started.
    expect(order.indexOf(1)).toBeLessThan(order.lastIndexOf(0));
  });
});

describe('byTime', () => {
  const f = (lane: number, t: number, kind: Frame['kind'] = 'arrive'): Frame =>
    ({ index: -1, lane, t, kind, at: 'x', packet: { id: 'p', lane } } as Frame);
  const cases: { name: string; in: Frame[]; want: [number, number][] }[] = [
    { name: 'empty', in: [], want: [] },
    { name: 'already ordered', in: [f(0, 0), f(0, 1), f(0, 2)], want: [[0, 0], [0, 1], [0, 2]] },
    { name: 'a later lane interleaves', in: [f(0, 0), f(0, 5), f(1, 2), f(1, 7)], want: [[0, 0], [1, 2], [0, 5], [1, 7]] },
    { name: 'ties keep the order they were made in', in: [f(0, 3), f(1, 3), f(0, 3)], want: [[0, 3], [1, 3], [0, 3]] },
  ];
  it.each(cases)('$name', ({ in: frames, want }) => {
    const out = byTime(frames);
    expect(out.map((x) => [x.lane, x.t])).toEqual(want);
    out.forEach((x, i) => expect(x.index).toBe(i));
  });
});

describe('containers', () => {
  const b = board(
    [el('alb'), el('eks', { catalogId: 'aws.eks' }),
      el('pod-a', { parentId: 'eks', level: 'component' }), el('pod-b', { parentId: 'eks', level: 'component' }),
      el('rds')],
    [rel('alb', 'eks'), rel('eks', 'rds')],
  );

  it('descends into a child and inherits the container relations', () => {
    const t = run(b, wf('alb'));
    const descend = t.frames.find((f) => f.kind === 'descend')!;
    expect(descend.at).toBe('eks');
    expect(['pod-a', 'pod-b']).toContain(descend.to);
    expect(sends(t)).toEqual(['eks', 'rds']);
    expect(t.frames.find((f) => f.kind === 'send' && f.to === 'rds')!.at).toBe(descend.to);
  });

  it('spreads requests over children across seeds', () => {
    const picked = new Set(Array.from({ length: 20 }, (_, s) => run(b, wf('alb', { seed: s + 1 })).frames.find((f) => f.kind === 'descend')!.to));
    expect(picked).toEqual(new Set(['pod-a', 'pod-b']));
  });

  it('enters at a child no sibling calls', () => {
    const inner = board(
      [el('svc', { level: 'container' }), el('ctrl', { parentId: 'svc', level: 'component' }), el('repo', { parentId: 'svc', level: 'component' })],
      [rel('ctrl', 'repo')],
    );
    for (let s = 1; s <= 10; s++) {
      expect(run(inner, wf('svc', { seed: s })).frames.find((f) => f.kind === 'descend')!.to).toBe('ctrl');
    }
  });
});

describe('route', () => {
  const b = board([el('lb', { transforms: [tf('r', { ops: [{ op: 'route', args: { to: ['b'] } }] })] }), el('a'), el('b')],
    [rel('lb', 'a'), rel('lb', 'b')]);
  it('narrows outgoing calls', () => expect(sends(run(b, wf('lb')))).toEqual(['b']));
});

describe('limits and loops', () => {
  it('a synchronous loop is reported, not followed', () => {
    const t = run(board([el('a'), el('b')], [rel('a', 'b'), rel('b', 'a')]), wf('a'));
    expect(errors(t).some((m) => m?.includes('loop'))).toBe(true);
    expect(t.outcome.status).toBe(508);
  });

  it('call depth is bounded', () => {
    const ids = Array.from({ length: 6 }, (_, i) => `n${i}`);
    const t = run(board(ids.map((id) => el(id)), ids.slice(1).map((id, i) => rel(ids[i], id))), wf('n0'), { maxDepth: 3 });
    expect(errors(t).some((m) => m?.includes('depth'))).toBe(true);
  });

  it('frames are bounded and the trace says so', () => {
    const t = run(board([el('a'), el('b'), el('c')], [rel('a', 'b'), rel('b', 'c')]), wf('a'), { maxFrames: 5 });
    expect(t.frames).toHaveLength(5);
    expect(t.truncated).toMatch(/stopped after 5 frames/);
  });

  it('an async loop is stopped by the frame bound', () => {
    const t = run(board([el('q', { catalogId: 'aws.sqs' }), el('w')], [rel('q', 'w'), rel('w', 'q', { mode: 'async' })]), wf('q'), { maxFrames: 200 });
    expect(t.truncated).toBeDefined();
  });

  it('rejects an entry that is not on the board', () => {
    expect(() => run(board([el('a')], []), wf('ghost'))).toThrow(/not on the board/);
  });
});

describe('user code', () => {
  const at = (transform: Transform) => board([el('api', { transforms: [transform] }), el('db')], [rel('api', 'db')]);
  const cases: { name: string; t: Transform; timedOut?: string[]; check: (t: Trace) => void }[] = [
    {
      name: 'a script changes the packet',
      t: tf('s', { script: 'packet.body.total = 99; return packet;' }),
      check: (t) => expect((t.frames.find((f) => f.kind === 'send')!.packet.body as any).total).toBe(99),
    },
    {
      name: 'a script that returns nothing keeps its edits',
      t: tf('s', { script: 'packet.headers["x-a"] = 1;' }),
      check: (t) => expect(t.frames.find((f) => f.kind === 'send')!.packet.headers!['x-a']).toBe('1'),
    },
    {
      name: 'a throwing script is a frame error and the request continues',
      t: tf('s', { script: 'throw new Error("boom")' }),
      check: (t) => {
        expect(errors(t)).toContain('s: script: boom');
        expect(sends(t)).toEqual(['db']);
      },
    },
    {
      name: 'a script returning a non-object is an error',
      t: tf('s', { script: 'return 5' }),
      check: (t) => expect(errors(t)[0]).toMatch(/must return the packet/),
    },
    {
      name: 'a script that does not compile is an error',
      t: tf('s', { script: 'return (' }),
      check: (t) => expect(errors(t)[0]).toMatch(/does not compile/),
    },
    {
      name: 'a timed-out script reports instead of running',
      t: tf('s', { script: 'while(true){}' }),
      timedOut: ['s'],
      check: (t) => expect(errors(t)).toContain('s: script timed out'),
    },
    {
      name: 'when false skips',
      t: tf('s', { when: 'headers["x-never"]', ops: [{ op: 'fail' }] }),
      check: (t) => {
        expect(t.outcome.status).toBe(200);
        expect(t.frames.find((f) => f.kind === 'transform')!.transform!.skipped).toBe(true);
      },
    },
    {
      name: 'when true runs',
      t: tf('s', { when: 'body.sku === 1', ops: [{ op: 'fail', args: { status: 503 } }] }),
      check: (t) => expect(t.outcome.status).toBe(503),
    },
    {
      name: 'a throwing when is an error',
      t: tf('s', { when: 'nope.nope', ops: [{ op: 'fail' }] }),
      check: (t) => {
        expect(errors(t)[0]).toMatch(/^s: when:/);
        expect(t.outcome.status).toBe(200);
      },
    },
    {
      name: 'bad op arguments are an error',
      t: tf('s', { ops: [{ op: 'setHeader', args: { value: 'x' } }] }),
      check: (t) => expect(errors(t)).toContain('s: name is required'),
    },
    {
      name: 'disabled transforms do not run',
      t: tf('s', { disabled: true, ops: [{ op: 'fail' }] }),
      check: (t) => expect(t.outcome.status).toBe(200),
    },
    {
      name: 'delay adds simulated time',
      t: tf('s', { ops: [{ op: 'delay', args: { ms: 500 } }] }),
      check: (t) => expect(t.outcome.durationMs).toBeGreaterThanOrEqual(500),
    },
    {
      name: 'respond answers without calling on',
      t: tf('s', { ops: [{ op: 'respond', args: { status: 201 } }] }),
      check: (t) => {
        expect(t.outcome.status).toBe(201);
        expect(sends(t)).toEqual([]);
      },
    },
    {
      name: 'log adds a log frame',
      t: tf('s', { ops: [{ op: 'log', args: { message: 'hello' } }] }),
      check: (t) => expect(t.frames.find((f) => f.kind === 'log')!.message).toBe('hello'),
    },
  ];
  it.each(cases)('$name', ({ t, timedOut, check }) => {
    check(run(at(t), wf('api'), { timedOut: new Set(timedOut ?? []) }));
  });

  it('reports each piece of user code before it runs', () => {
    const seen: string[] = [];
    run(at(tf('s', { when: 'true', script: 'return packet' })), wf('api'), { onUserCode: (id) => seen.push(id) });
    expect(seen).toEqual(['s', 's']);
  });
});

describe('transform scopes all apply', () => {
  const b = board(
    [el('sys', { level: 'context', transforms: [tf('sys-t', { ops: [{ op: 'setHeader', args: { name: 'x-sys', value: '1' } }] })] }),
      el('api', { parentId: 'sys' }), el('db')],
    [rel('api', 'db', { transforms: [tf('rel-t', { ops: [{ op: 'setHeader', args: { name: 'x-rel', value: '1' } }] })] })],
    { transforms: [tf('board-t', { ops: [{ op: 'setHeader', args: { name: 'x-board', value: '1' } }] })] },
  );
  const w = wf('api', { transforms: [tf('wf-t', { ops: [{ op: 'setHeader', args: { name: 'x-wf', value: '1' } }] })] });
  it('board, ancestor, relation and workflow transforms all reach the database', () => {
    const atDb = run(b, w).frames.find((f) => f.kind === 'arrive' && f.at === 'db')!;
    expect(atDb.packet.headers).toMatchObject({ 'x-board': '1', 'x-sys': '1', 'x-rel': '1', 'x-wf': '1' });
  });
});

describe('latency', () => {
  const arriveAt = (t: Trace, at: string) => t.frames.find((f) => f.kind === 'arrive' && f.at === at)!.t;
  const b = board([el('a', { catalogId: 'custom.slow' }), el('b', { catalogId: 'generic.http-service' })], [rel('a', 'b')]);
  const cases: { name: string; latencies?: Record<string, number>; wantA: number }[] = [
    { name: 'an unknown catalog id costs 1ms', wantA: 1 },
    { name: 'a latency from the host wins', latencies: { 'custom.slow': 250 }, wantA: 250 },
    { name: 'zero is a latency, not a missing one', latencies: { 'custom.slow': 0 }, wantA: 0 },
  ];
  it.each(cases)('$name', ({ latencies, wantA }) => {
    const t = run(b, wf('a', { request: {} }), { latencies });
    expect(arriveAt(t, 'a')).toBe(wantA);
    expect(arriveAt(t, 'b')).toBeGreaterThan(wantA);
  });
});
