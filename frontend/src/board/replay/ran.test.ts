import { describe, expect, it } from 'vitest';
import type { BoardElement } from '../../types';
import { fixtureBoard } from '../model/fixtures';
import type { Frame } from '../sim/trace';
import { ranLabel, versionsRan, type RanVersion } from './ran';

// The fixture's Shop has a second version drawn, its API a name of its own,
// and the IdP nothing but "version 1".
const extra: Record<string, Partial<BoardElement>> = {
  shop: { versionName: 'version 2', versions: [{ name: 'version 1' }, { name: 'version 2' }] },
  api: { versionName: 'with a cache' },
};
const elements = fixtureBoard().elements.map((e) => ({ ...e, ...extra[e.id] }));
const frames = (...hops: [string, string?][]) => hops.map(([at, to]) => ({ at, to }) as Frame);

const shop = { name: 'Shop', version: 'version 2' };
const api = { name: 'API', version: 'with a cache' };

describe('versionsRan', () => {
  const cases: { name: string; frames: Frame[]; want: RanVersion[] }[] = [
    { name: 'a box passed through', frames: frames(['shop']), want: [shop] },
    { name: 'the boxes a step inside them is inside', frames: frames(['web', 'ctrl']), want: [shop, api] },
    { name: 'nothing for boxes the run never reached', frames: frames(['web'], ['idp']), want: [] },
    { name: 'each once, however often it is passed', frames: frames(['ctrl'], ['repo'], ['api', 'db']), want: [shop, api] },
  ];
  it.each(cases)('$name', ({ frames, want }) => {
    expect(versionsRan(elements, frames)).toEqual(want);
  });
});

describe('ranLabel', () => {
  const cache = { name: 'Cache', version: 'v3' };
  const cases: { name: string; ran: RanVersion[]; want: string }[] = [
    { name: 'no versions, nothing to say', ran: [], want: '' },
    { name: 'one', ran: [shop], want: 'Shop: version 2' },
    { name: 'two', ran: [shop, api], want: 'Shop: version 2, API: with a cache' },
    { name: 'more are counted', ran: [shop, api, cache, cache], want: 'Shop: version 2, API: with a cache, +2 more' },
  ];
  it.each(cases)('$name', ({ ran, want }) => {
    expect(ranLabel(ran)).toBe(want);
  });
});
