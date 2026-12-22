import { describe, expect, it } from 'vitest';
import type { BoardRelation, EdgeColors } from '../../types';
import { edgeColor, FAMILIES, legend, pickerValue, protocolColor, relationColor, SPARE } from './colors';

type Rel = Pick<BoardRelation, 'protocol' | 'color'>;
const web = FAMILIES.find((f) => f.name === 'Web')!.color;
const queues = FAMILIES.find((f) => f.name === 'Queues & streams')!.color;
const messaging = FAMILIES.find((f) => f.name === 'Messaging')!.color;

describe('protocolColor', () => {
  const cases: { protocol?: string; want: string | undefined }[] = [
    { protocol: undefined, want: undefined },
    { protocol: '', want: undefined },
    { protocol: '  ', want: undefined },
    { protocol: 'https', want: web },
    { protocol: 'HTTP', want: web },
    { protocol: 'graphql', want: web },
    { protocol: 'sqs', want: queues },
    { protocol: 'nats', want: messaging },
  ];
  it.each(cases)('$protocol', ({ protocol, want }) => expect(protocolColor(protocol)).toBe(want));

  it('an unknown protocol gets a stable spare colour', () => {
    const c = protocolColor('carrier-pigeon')!;
    expect(SPARE).toContain(c);
    expect(protocolColor('carrier-pigeon')).toBe(c);
    expect(protocolColor('Carrier-Pigeon')).toBe(c);
  });

  it('no two families share a colour, nor a family and a spare', () => {
    const all = [...FAMILIES.map((f) => f.color), ...SPARE];
    expect(new Set(all).size).toBe(all.length);
  });

  it('no protocol sits in two families', () => {
    const all = FAMILIES.flatMap((f) => f.protocols);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('relationColor', () => {
  const cases: { name: string; r: Rel; mode?: EdgeColors; want: string | undefined }[] = [
    { name: 'protocol by default', r: { protocol: 'https' }, want: web },
    { name: 'protocol when asked', r: { protocol: 'https' }, mode: 'protocol', want: web },
    { name: 'own colour wins', r: { protocol: 'https', color: '#123456' }, want: '#123456' },
    { name: 'plain board: neutral', r: { protocol: 'https' }, mode: 'plain', want: undefined },
    { name: 'plain board: own colour still wins', r: { protocol: 'https', color: '#abc' }, mode: 'plain', want: '#abc' },
    { name: 'no protocol: neutral', r: {}, want: undefined },
  ];
  it.each(cases)('$name', ({ r, mode, want }) => expect(relationColor(r, mode)).toBe(want));
});

describe('edgeColor', () => {
  const cases: { name: string; rs: Rel[]; mode?: EdgeColors; want: string | undefined }[] = [
    { name: 'one relation', rs: [{ protocol: 'sqs' }], want: queues },
    { name: 'same family agrees', rs: [{ protocol: 'http' }, { protocol: 'https' }], want: web },
    { name: 'families disagree: neutral', rs: [{ protocol: 'http' }, { protocol: 'sqs' }], want: undefined },
    { name: 'same own colour agrees', rs: [{ color: '#111' }, { color: '#111' }], want: '#111' },
    { name: 'plain: neutral', rs: [{ protocol: 'http' }], mode: 'plain', want: undefined },
    { name: 'short and long spelling agree', rs: [{ color: '#abc' }, { color: '#aabbcc' }], want: '#abc' },
    { name: 'letter case agrees', rs: [{ color: '#AABBCC' }, { color: '#aabbcc' }], want: '#AABBCC' },
    { name: 'own colour matching the family agrees', rs: [{ color: '#58A6FF' }, { protocol: 'http' }], want: '#58A6FF' },
    { name: 'different own colours: neutral', rs: [{ color: '#abc' }, { color: '#abd' }], want: undefined },
    { name: 'one coloured, one neutral: neutral', rs: [{ color: '#abc' }, { protocol: 'http' }], mode: 'plain', want: undefined },
    { name: 'no relations: neutral', rs: [], want: undefined },
  ];
  it.each(cases)('$name', ({ rs, mode, want }) => expect(edgeColor(rs, mode)).toBe(want));
});

describe('legend', () => {
  const rs: Rel[] = [
    { protocol: 'sqs' }, { protocol: 'https' }, { protocol: 'http' }, { protocol: 'https' },
    { protocol: 'zeta' }, { protocol: 'alpha' }, { protocol: 'nats', color: '#000' }, {},
  ];
  it('one row per family in use, in family order, then unknowns by name', () => {
    expect(legend(rs, undefined).map((e) => [e.label, e.protocols])).toEqual([
      ['Web', ['http', 'https']],
      ['Queues & streams', ['sqs']],
      ['alpha', ['alpha']],
      ['zeta', ['zeta']],
    ]);
  });
  it('only unknown protocols are marked other', () => {
    expect(legend(rs, undefined).map((e) => !!e.other)).toEqual([false, false, true, true]);
  });
  it('an unknown row has the colour its arrows are drawn in', () => {
    expect(legend(rs, 'protocol').find((e) => e.label === 'zeta')!.color).toBe(protocolColor('zeta'));
  });
  it('a plain board has no legend', () => expect(legend(rs, 'plain')).toEqual([]));
  it('a board without relations has no legend', () => expect(legend([], undefined)).toEqual([]));
});

describe('pickerValue', () => {
  const cases: { in: string | undefined; want: string }[] = [
    { in: undefined, want: '#8b949e' },
    { in: '', want: '#8b949e' },
    { in: '#abc', want: '#aabbcc' },
    { in: '#ABC', want: '#aabbcc' },
    { in: '#A1B2C3', want: '#a1b2c3' },
  ];
  it.each(cases)('$in', (c) => expect(pickerValue(c.in)).toBe(c.want));
});
