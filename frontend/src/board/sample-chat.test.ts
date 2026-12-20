// The chat sample, replayed: each workflow tells one story, and these pin it.
import { describe, expect, it } from 'vitest';
import { buildHierarchy, childrenOf, LEVELS } from './model/hierarchy';
import { getEntry } from './catalog/registry';
import { sampleBoard } from './sample';
import { simulate } from './sim/engine';
import { functionEvaluator } from './sim/evaluator';
import type { Trace } from './sim/trace';

const b = sampleBoard('chat');
const run = (id: string, seed?: number): Trace => {
  const wf = b.workflows!.find((w) => w.id === id)!;
  return simulate(b, seed === undefined ? wf : { ...wf, seed }, { evaluator: functionEvaluator() });
};
const arrived = (t: Trace, lane?: number) =>
  new Set(t.frames.filter((f) => f.kind === 'arrive' && (lane === undefined || f.lane === lane)).map((f) => f.at));

describe('chat sample shape', () => {
  it('uses every C4 level and only known catalog entries', () => {
    expect(new Set(b.elements.map((e) => e.level))).toEqual(new Set(LEVELS));
    for (const e of b.elements) expect(getEntry(e.catalogId), e.id).toBeDefined();
  });

  it('opens on people and one system', () => {
    expect(childrenOf(buildHierarchy(b.elements), null).map((e) => e.id)).toEqual(['sender', 'chat', 'recipient', 'apns']);
  });
});

describe('chat workflows', () => {
  const cases: { id: string; status: number; reaches: string[]; avoids: string[] }[] = [
    { id: 'send-online', status: 200, reaches: ['ws', 'cognito', 'validator', 'moderation', 'presence', 'dynamo', 'kafka', 'delivery', 'recipient'], avoids: ['apns'] },
    { id: 'send-offline', status: 200, reaches: ['kafka', 'push', 'apns', 'recipient'], avoids: [] },
    { id: 'no-token', status: 401, reaches: ['cognito'], avoids: ['send-handler', 'kafka'] },
    { id: 'spam', status: 422, reaches: ['moderation'], avoids: ['dynamo', 'kafka'] },
  ];
  it.each(cases)('$id answers $status', ({ id, status, reaches, avoids }) => {
    const t = run(id);
    expect(t.outcome.status).toBe(status);
    expect(t.truncated).toBeUndefined();
    const seen = arrived(t);
    for (const r of reaches) expect(seen.has(r), `reaches ${r}`).toBe(true);
    for (const a of avoids) expect(seen.has(a), `avoids ${a}`).toBe(false);
  });

  const delivery: { id: string; socket: boolean }[] = [
    { id: 'send-online', socket: true },
    { id: 'send-offline', socket: false },
  ];
  it.each(delivery)('$id delivers by socket=$socket, push=!socket, on async lanes', ({ id, socket }) => {
    const t = run(id);
    const async = t.frames.filter((f) => f.lane > 0);
    const reached = (from: string) => async.some((f) => f.kind === 'send' && f.at === from && f.to === (from === 'delivery' ? 'recipient' : 'apns'));
    expect(reached('delivery')).toBe(socket);
    expect(reached('push')).toBe(!socket);
  });

  it('the message is stamped by the code-level validator before it is stored', () => {
    const t = run('send-online');
    const stored = t.frames.find((f) => f.kind === 'arrive' && f.at === 'dynamo');
    expect((stored?.packet.body as { messageId?: string }).messageId).toBe('msg-1');
  });
});
