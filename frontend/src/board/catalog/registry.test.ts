import { describe, expect, it } from 'vitest';
import { allEntries, getEntry, instantiate, providers, searchEntries } from './registry';
import { isOpName } from '../transform/names';
import type { ComponentKind } from './types';
import type { C4Level, OpName } from '../../types';

// Mirrors catalogIDRe in internal/board/validate.go: an entry whose id the
// importer rejects would make every board using it unimportable.
const CATALOG_ID = /^[a-z0-9]+\.[a-z0-9-]{1,48}$/;
const ID_RULE = /^[A-Za-z0-9_.:-]{1,64}$/;

const entries = allEntries();

describe('every catalog entry', () => {
  it.each(entries.map((e) => [e.id, e] as const))('%s is well formed', (_, e) => {
    expect(e.id).toMatch(CATALOG_ID);
    expect(e.id.startsWith(`${e.provider}.`)).toBe(true);
    expect(e.label).not.toBe('');
    expect([...e.badge].length).toBeLessThanOrEqual(4);
    expect(e.protocols.length).toBeGreaterThan(0);
    expect(e.latencyMs).toBeGreaterThanOrEqual(0);
    for (const d of e.defaults) {
      expect((d.ops ?? []).length + (d.script ? 1 : 0)).toBeGreaterThan(0);
      for (const op of d.ops ?? []) expect(isOpName(op.op), `${e.id}: ${op.op}`).toBe(true);
    }
  });

  it('ids are unique', () => {
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  });

  it('includes every provider, AWS first', () => {
    expect(providers.map((p) => p.id)).toEqual(['aws', 'k8s', 'generic', 'tech']);
  });
});

describe('default behaviour by kind', () => {
  const cases: { kind: ComponentKind; op: OpName }[] = [
    { kind: 'cache', op: 'cacheLookup' },
    { kind: 'cdn', op: 'cacheLookup' },
    { kind: 'queue', op: 'enqueue' },
    { kind: 'topic', op: 'fanOut' },
    { kind: 'stream', op: 'fanOut' },
    { kind: 'identity', op: 'authCheck' },
    { kind: 'gateway', op: 'rateLimit' },
  ];
  it.each(cases)('every $kind has $op', ({ kind, op }) => {
    const ofKind = entries.filter((e) => e.kind === kind);
    expect(ofKind.length).toBeGreaterThan(0);
    for (const e of ofKind) {
      expect(e.defaults.flatMap((d) => d.ops ?? []).some((o) => o.op === op), e.id).toBe(true);
    }
  });
});

describe('AWS coverage', () => {
  const required = ['route53', 'cloudfront', 'waf', 'api-gateway', 'alb', 'nlb', 'vpc', 'eks', 'eks-pod',
    'ecs-service', 'lambda', 'ec2', 'rds', 'dynamodb', 'elasticache', 's3', 'sqs', 'sns', 'eventbridge',
    'kinesis', 'msk', 'cognito', 'step-functions'];
  it.each(required)('aws.%s exists', (name) => expect(getEntry(`aws.${name}`)).toBeDefined());
});

describe('searchEntries', () => {
  const cases = [
    { q: '', min: entries.length },
    { q: 'queue', includes: 'aws.sqs' },
    { q: 'REDIS', includes: 'generic.redis' },
    { q: 'nats', includes: 'generic.nats' },
    { q: 'queue group', includes: 'generic.nats' },
    { q: 'nothing-matches-this', max: 0 },
  ];
  it.each(cases)('"$q"', ({ q, min, includes, max }) => {
    const ids = searchEntries(q).map((e) => e.id);
    if (min !== undefined) expect(ids.length).toBeGreaterThanOrEqual(min);
    if (includes) expect(ids).toContain(includes);
    if (max !== undefined) expect(ids.length).toBeLessThanOrEqual(max);
  });
});

describe('instantiate', () => {
  const cases: { entry: string; parentLevel: C4Level | null; level: C4Level }[] = [
    { entry: 'aws.alb', parentLevel: null, level: 'container' },
    { entry: 'generic.person', parentLevel: null, level: 'context' },
    { entry: 'generic.person', parentLevel: 'container', level: 'container' },
    { entry: 'aws.eks-pod', parentLevel: 'container', level: 'component' },
    { entry: 'aws.rds', parentLevel: 'component', level: 'component' },
  ];
  it.each(cases)('$entry in $parentLevel → $level', ({ entry, parentLevel, level }) => {
    const el = instantiate(getEntry(entry)!, {
      parentLevel, parentId: parentLevel ? 'p' : undefined, x: 10.4, y: 20.6,
      takenElementIds: new Set(), takenTransformIds: new Set(),
    });
    expect(el.level).toBe(level);
    expect(el.catalogId).toBe(entry);
    expect(el.id).toMatch(ID_RULE);
    expect([el.x, el.y]).toEqual([10, 21]);
    expect(el.parentId).toBe(parentLevel ? 'p' : undefined);
  });

  it('gives default transforms fresh, unique ids', () => {
    const entry = getEntry('aws.cognito')!;
    const taken = new Set<string>();
    const a = instantiate(entry, { parentLevel: null, x: 0, y: 0, takenElementIds: new Set(), takenTransformIds: taken });
    a.transforms!.forEach((t) => taken.add(t.id));
    const b = instantiate(entry, { parentLevel: null, x: 0, y: 0, takenElementIds: new Set([a.id]), takenTransformIds: taken });
    const ids = [...a.transforms!, ...b.transforms!].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(a.id).not.toBe(b.id);
    // Defaults are copied, not shared: editing one element must not edit the catalog.
    a.transforms![0].ops![0].args!.header = 'changed';
    expect(entry.defaults[0].ops![0].args!.header).toBe('authorization');
  });
});
