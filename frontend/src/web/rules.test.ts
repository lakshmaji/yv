import { describe, expect, it } from 'vitest';
import { createRules, type Call } from './rules';

const answering = (answer: string): Call => () => answer;

describe('createRules', () => {
  it.each<{ name: string; op: 'parse' | 'icon'; answer: string; want: object }>([
    { name: 'a failure where errors are listed joins the list', op: 'parse', answer: '{"error":"boom"}', want: { errors: ['boom'] } },
    { name: 'a failure where one error is named stays', op: 'icon', answer: '{"error":"boom"}', want: { error: 'boom' } },
    { name: 'an answer passes through', op: 'parse', answer: '{"path":"p"}', want: { path: 'p' } },
  ])('$name', async ({ op, answer, want }) => {
    const rules = createRules(async () => answering(answer));
    expect(await rules[op](new Uint8Array())).toEqual(want);
  });

  it('loads once, and again after a download that failed', async () => {
    let loads = 0;
    const rules = createRules(async () => {
      if (++loads === 1) throw new Error('offline');
      return answering('{"maxFileBytes":1,"maxIconBytes":2}');
    });
    await expect(rules.limits()).rejects.toThrow('offline');
    await expect(rules.limits()).resolves.toEqual({ maxFileBytes: 1, maxIconBytes: 2 });
    await rules.limits();
    expect(loads).toBe(2);
  });
});
