import { describe, expect, it } from 'vitest';
import { newId } from './ids';

const ID_RULE = /^[A-Za-z0-9_.:-]{1,64}$/;

describe('newId', () => {
  const cases = [
    { prefix: 'ALB', want: /^alb-[a-z0-9]{6}$/ },
    { prefix: 'Orders Service!', want: /^orders-service-[a-z0-9]{6}$/ },
    { prefix: '日本', want: /^id-[a-z0-9]{6}$/ },
    { prefix: 'x'.repeat(100), want: /^x{40}-[a-z0-9]{6}$/ },
  ];
  it.each(cases)('$prefix', ({ prefix, want }) => {
    const id = newId(prefix);
    expect(id).toMatch(want);
    expect(id).toMatch(ID_RULE);
  });

  it('skips taken ids', () => {
    let calls = 0;
    // First six draws spell "aaaaaa", then "bbbbbb".
    const random = () => (calls++ < 6 ? 0 : 1 / 36 + 0.001);
    expect(newId('x', new Set(['x-aaaaaa']), random)).toBe('x-bbbbbb');
  });
});
