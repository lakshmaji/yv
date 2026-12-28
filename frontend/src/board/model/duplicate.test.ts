import { describe, expect, it } from 'vitest';
import type { Board, BoardElement } from '../../types';
import { copyBox, type BoxCopy } from './duplicate';
import { applyEdit, type EditOp } from './edits';
import { EditError } from './editError';
import { fixtureBoard } from './fixtures';
import { takenIds } from './versions';

/** Ids that say what they were made from: "api-1", "controller-2". */
function counting() {
  let n = 0;
  return (prefix: string) => `${prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${++n}`;
}

const at = { x: 40, y: 200 };
const copyOf = (b: Board, id: string): BoxCopy => copyBox(b, id, at, counting());
const byName = (c: BoxCopy, name: string) => c.elements.find((e) => e.name === name)!;

/** fixtureBoard with something of everything on the API and inside it. */
function rich(): Board {
  const b = fixtureBoard();
  const api = b.elements.find((e) => e.id === 'api')!;
  Object.assign(api, {
    technology: 'Go', fill: '#112233', x: 1, y: 2, w: 260, h: 120, birdsEye: { x: 5, y: 6 },
    transforms: [{ id: 't-api', name: 'auth', ops: [{ op: 'log' }] }],
    versionName: 'v2', versions: [{ name: 'v1', component: { name: 'API' } }, { name: 'v2' }],
  } satisfies Partial<BoardElement>);
  b.elements.find((e) => e.id === 'ctrl')!.birdsEye = { x: 7, y: 8 };
  const inside = b.relations.find((r) => r.id === 'r-ctrl-repo')!;
  inside.route = { from: { side: 'right', at: 0.5 }, via: [{ x: 10, y: 20 }] };
  inside.transforms = [{ id: 't-arrow', ops: [{ op: 'log' }] }];
  return b;
}

describe('copyBox', () => {
  it('copies the box and everything inside it, under new ids', () => {
    const c = copyOf(fixtureBoard(), 'api');
    expect(c.elements.map((e) => [e.id, e.name, e.parentId])).toEqual([
      ['api-1', 'API (copy)', 'shop'],
      ['controller-2', 'Controller', 'api-1'],
      ['repository-3', 'Repository', 'api-1'],
    ]);
    expect(c.id).toBe('api-1');
  });

  it('copies only the connections with both ends inside', () => {
    const c = copyOf(fixtureBoard(), 'api');
    expect(c.relations).toEqual([
      { id: 'controller-2-repository-3-4', from: 'controller-2', to: 'repository-3', protocol: 'call' },
    ]);
  });

  it('keeps what the box is, and gives its transforms new ids', () => {
    const c = copyOf(rich(), 'api');
    expect(byName(c, 'API (copy)')).toEqual({
      id: 'api-1', parentId: 'shop', level: 'container', name: 'API (copy)', technology: 'Go', fill: '#112233',
      x: 40, y: 200, w: 260, h: 120, transforms: [{ id: 'auth-4', name: 'auth', ops: [{ op: 'log' }] }],
    });
    expect(byName(c, 'Controller').birdsEye).toEqual({ x: 7, y: 8 });
    expect(c.relations[0].route).toEqual({ from: { side: 'right', at: 0.5 }, via: [{ x: 10, y: 20 }] });
    expect(c.relations[0].transforms).toEqual([{ id: 'transform-6', ops: [{ op: 'log' }] }]);
  });

  // A route names what to send to; a copy's must name its own, or it calls
  // nothing, or picks at random where its weights said otherwise.
  it('points its routes at its own boxes and connections', () => {
    const b = fixtureBoard();
    b.elements.find((e) => e.id === 'api')!.transforms = [{ id: 't', ops: [
      { op: 'route', args: { to: ['ctrl', 'r-ctrl-repo', 'db'] } },
      { op: 'route', args: { to: 'repo, db' } },
      { op: 'route', args: { weights: { ctrl: 3, db: 1 } } },
    ] }];
    b.relations.find((r) => r.id === 'r-ctrl-repo')!.transforms = [{ id: 'u', ops: [{ op: 'route', args: { to: ['repo'] } }] }];
    const c = copyOf(b, 'api');
    expect(byName(c, 'API (copy)').transforms![0].ops!.map((o) => o.args)).toEqual([
      { to: ['controller-2', 'controller-2-repository-3-5', 'db'] },
      { to: 'repository-3, db' },
      { weights: { 'controller-2': 3, db: 1 } },
    ]);
    expect(c.relations[0].transforms![0].ops![0].args).toEqual({ to: ['repository-3'] });
    expect(b.elements.find((e) => e.id === 'api')!.transforms![0].ops![0].args).toEqual({ to: ['ctrl', 'r-ctrl-repo', 'db'] });
  });

  it('leaves the original as it was', () => {
    const b = rich();
    const before = structuredClone(b);
    copyOf(b, 'api');
    expect(b).toEqual(before);
  });

  const named: { name: string; siblings: string[]; want: string }[] = [
    { name: 'says it is a copy', siblings: [], want: 'API (copy)' },
    { name: 'numbers a second one', siblings: ['API (copy)'], want: 'API (copy) 2' },
    { name: 'past every taken number', siblings: ['API (copy)', 'API (copy) 2'], want: 'API (copy) 3' },
  ];
  it.each(named)('$name', ({ siblings, want }) => {
    const b = fixtureBoard();
    b.elements.push(...siblings.map((name, i): BoardElement => ({ id: `s${i}`, parentId: 'shop', level: 'container', name })));
    expect(copyOf(b, 'api').elements[0].name).toBe(want);
  });

  it('refuses a box that is not on the board', () => {
    expect(() => copyOf(fixtureBoard(), 'ghost')).toThrow(EditError);
  });
});

describe('addElements', () => {
  const add = (b: Board, c: Pick<BoxCopy, 'elements' | 'relations'>) =>
    applyEdit(b, { type: 'addElements', elements: c.elements, relations: c.relations });

  it('adds a copy, clashing with nothing drawn or stored', () => {
    const b = applyEdit(rich(), { type: 'newVersion', id: 'api' });
    const copy = copyBox(b, 'api', at);
    const next = add(b, copy);
    expect(next.elements).toHaveLength(b.elements.length + 3);
    expect(next.relations).toHaveLength(b.relations.length + 1);
    const before = takenIds(b);
    for (const e of copy.elements) expect(before.elements).not.toContain(e.id);
    for (const e of copy.elements) for (const t of e.transforms ?? []) expect(before.transforms).not.toContain(t.id);
  });

  const box = (id: string, extra: Partial<BoardElement> = {}): BoardElement => ({ id, level: 'container', name: id, ...extra });
  const refused: { name: string; op: Extract<EditOp, { type: 'addElements' }>; why: string }[] = [
    { name: 'nothing', op: { type: 'addElements', elements: [], relations: [] }, why: 'no box to add' },
    { name: 'a taken id', op: { type: 'addElements', elements: [box('api')], relations: [] }, why: 'element api already exists' },
    { name: 'the same id twice', op: { type: 'addElements', elements: [box('a'), box('a')], relations: [] }, why: 'element a already exists' },
    { name: 'a box with no name', op: { type: 'addElements', elements: [box('a', { name: ' ' })], relations: [] }, why: 'needs a name' },
    { name: 'a missing parent', op: { type: 'addElements', elements: [box('a', { parentId: 'ghost' })], relations: [] }, why: 'parent ghost' },
    { name: 'a box too shallow for its parent', op: { type: 'addElements', elements: [box('a', { parentId: 'ctrl' })], relations: [] }, why: 'cannot sit inside a component' },
    { name: 'an arrow to nothing', op: { type: 'addElements', elements: [box('a')], relations: [{ id: 'r', from: 'a', to: 'ghost' }] }, why: 'both ends' },
    { name: 'an arrow to itself', op: { type: 'addElements', elements: [box('a')], relations: [{ id: 'r', from: 'a', to: 'a' }] }, why: 'connect to itself' },
    { name: 'a taken arrow id', op: { type: 'addElements', elements: [box('a')], relations: [{ id: 'r-api-db', from: 'a', to: 'db' }] }, why: 'relation r-api-db already exists' },
    { name: 'a taken transform id', op: { type: 'addElements', elements: [box('a', { transforms: [{ id: 't', ops: [] }] }), box('b', { transforms: [{ id: 't', ops: [] }] })], relations: [] }, why: 'transform t already exists' },
  ];
  it.each(refused)('refuses $name', ({ op, why }) => {
    expect(() => applyEdit(fixtureBoard(), op)).toThrow(why);
  });

  it('refuses a copy that would put the board past what a file holds', () => {
    const b = fixtureBoard();
    while (b.elements.length < 1998) b.elements.push(box(`f${b.elements.length}`));
    expect(() => add(b, copyOf(b, 'api'))).toThrow('over 2000 elements');
  });
});
