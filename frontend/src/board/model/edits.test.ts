import { describe, expect, it } from 'vitest';
import { applyEdit, commit, EditError, HISTORY_LIMIT, redo, startHistory, undo, type EditOp } from './edits';
import { fixtureBoard } from './fixtures';
import type { Board } from '../../types';

describe('applyEdit succeeds', () => {
  const cases: { name: string; prep?: EditOp; op: EditOp; check: (b: Board) => unknown }[] = [
    { name: 'renameBoard', op: { type: 'renameBoard', name: 'New' }, check: (b) => expect(b.name).toBe('New') },
    {
      name: 'renameBoard alone keeps the description',
      prep: { type: 'renameBoard', name: 'New', description: 'Orders.' },
      op: { type: 'renameBoard', name: 'Newer' },
      check: (b) => expect(b.description).toBe('Orders.'),
    },
    {
      name: 'renameBoard with an emptied description removes it',
      prep: { type: 'renameBoard', name: 'New', description: 'Orders.' },
      op: { type: 'renameBoard', name: 'New', description: undefined },
      check: (b) => expect(b.description).toBeUndefined(),
    },
    { name: 'setNodeStyle icon', op: { type: 'setNodeStyle', style: 'icon' }, check: (b) => expect(b.nodeStyle).toBe('icon') },
    // 'card' is the default and is stored as the field's absence.
    { name: 'setNodeStyle card', op: { type: 'setNodeStyle', style: 'card' }, check: (b) => expect('nodeStyle' in b).toBe(false) },
    {
      name: 'setLook sets all three',
      op: { type: 'setLook', layout: 'layered-lr', edgeStyle: 'orthogonal', edgeColors: 'plain' },
      check: (b) => expect([b.layout, b.edgeStyle, b.edgeColors]).toEqual(['layered-lr', 'orthogonal', 'plain']),
    },
    {
      name: 'setLook defaults are absences',
      op: { type: 'setLook', layout: 'grid', edgeStyle: 'straight', edgeColors: 'protocol' },
      check: (b) => expect(['layout', 'edgeStyle', 'edgeColors'].filter((k) => k in b)).toEqual([]),
    },
    {
      name: 'setLook leaves what it is not given',
      op: { type: 'setLook', edgeStyle: 'curved' },
      check: (b) => expect([b.layout, b.edgeStyle]).toEqual([undefined, 'curved']),
    },
    {
      name: 'setBirdsEye rounds and stores',
      op: { type: 'setBirdsEye', id: 'api', at: { x: 10.6, y: 4.2 } },
      check: (b) => expect(b.elements.find((e) => e.id === 'api')!.birdsEye).toEqual({ x: 11, y: 4 }),
    },
    {
      name: 'setBirdsEye keeps above-left of the frame: the frame grows that way',
      op: { type: 'setBirdsEye', id: 'api', at: { x: -30, y: -1 } },
      check: (b) => expect(b.elements.find((e) => e.id === 'api')!.birdsEye).toEqual({ x: -30, y: -1 }),
    },
    {
      name: 'setBirdsEye clamps past the negative bound, as Go validates',
      op: { type: 'setBirdsEye', id: 'api', at: { x: -2e6, y: -1_000_000 } },
      check: (b) => expect(b.elements.find((e) => e.id === 'api')!.birdsEye).toEqual({ x: -1_000_000, y: -1_000_000 }),
    },
    {
      name: 'setBirdsEye keeps the boundary and clamps past it, as Go validates',
      op: { type: 'setBirdsEye', id: 'api', at: { x: 1_000_000, y: 1_000_040 } },
      check: (b) => expect(b.elements.find((e) => e.id === 'api')!.birdsEye).toEqual({ x: 1_000_000, y: 1_000_000 }),
    },
    {
      name: 'setRoute clamps corners to within MAX_COORD of the middle',
      op: { type: 'setRoute', id: 'r-repo-db', route: { via: [{ x: 1_000_000, y: -1_000_200 }, { x: -2e9, y: 5 }] } },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')!.route).toEqual({
        via: [{ x: 1_000_000, y: -1_000_000 }, { x: -1_000_000, y: 5 }],
      }),
    },
    {
      name: 'setBirdsEye null hands it back to the layout',
      op: { type: 'setBirdsEye', id: 'api', at: null },
      check: (b) => expect('birdsEye' in b.elements.find((e) => e.id === 'api')!).toBe(false),
    },
    {
      name: 'setBoxColors colours several boxes, lower-cased',
      op: { type: 'setBoxColors', ids: ['repo', 'db'], fill: '#FFEC99', stroke: '#1971c2' },
      check: (b) => {
        for (const id of ['repo', 'db']) expect(b.elements.find((e) => e.id === id)).toMatchObject({ fill: '#ffec99', stroke: '#1971c2' });
        expect(b.elements.find((e) => e.id === 'web')!.fill).toBeUndefined();
      },
    },
    {
      name: 'setBoxColors null clears one colour and keeps the other',
      op: { type: 'setBoxColors', ids: ['repo'], fill: null },
      check: (b) => expect('fill' in b.elements.find((e) => e.id === 'repo')!).toBe(false),
    },
    {
      name: 'setBoxColors takes a transparent fill',
      op: { type: 'setBoxColors', ids: ['repo'], fill: 'transparent' },
      check: (b) => expect(b.elements.find((e) => e.id === 'repo')!.fill).toBe('transparent'),
    },
    {
      name: 'setArrowStyle styles several arrows, colour lower-cased',
      op: { type: 'setArrowStyle', ids: ['r-repo-db', 'r-web-ctrl'], look: { color: '#E03131', strokeWidth: 'bold', strokeStyle: 'dotted', edgeStyle: 'curved', startHead: 'dot', endHead: 'arrow' } },
      check: (b) => {
        for (const id of ['r-repo-db', 'r-web-ctrl']) {
          expect(b.relations.find((r) => r.id === id)).toMatchObject({ color: '#e03131', strokeWidth: 'bold', strokeStyle: 'dotted', edgeStyle: 'curved', startHead: 'dot', endHead: 'arrow' });
        }
        expect(b.relations.find((r) => r.id === 'r-ctrl-idp')!.strokeWidth).toBeUndefined();
      },
    },
    {
      name: 'setArrowStyle defaults and nulls are stored as absences',
      prep: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { color: '#abc', strokeWidth: 'extra', strokeStyle: 'dashed', edgeStyle: 'orthogonal', startHead: 'bar', endHead: 'dot' } },
      op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { color: null, strokeWidth: 'thin', strokeStyle: null, edgeStyle: null, startHead: 'none', endHead: 'triangle' } },
      check: (b) => {
        const r = b.relations.find((x) => x.id === 'r-repo-db')!;
        for (const k of ['color', 'strokeWidth', 'strokeStyle', 'edgeStyle', 'startHead', 'endHead']) expect(k in r, k).toBe(false);
      },
    },
    {
      name: 'setArrowStyle leaves out what it is not given',
      prep: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { strokeWidth: 'bold', endHead: 'dot' } },
      op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { startHead: 'arrow' } },
      check: (b) => expect(b.relations.find((x) => x.id === 'r-repo-db')).toMatchObject({ strokeWidth: 'bold', endHead: 'dot', startHead: 'arrow' }),
    },
    {
      name: 'setArrowStyle: a new shape drops the corners, keeps the pinned ends',
      prep: { type: 'setRoute', id: 'r-repo-db', route: { from: { side: 'right', at: 0.5 }, via: [{ x: 10, y: 20 }, { x: 30, y: 20 }] } },
      op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { edgeStyle: 'curved' } },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')!.route).toEqual({ from: { side: 'right', at: 0.5 } }),
    },
    {
      name: 'setArrowStyle: a new shape with nothing pinned drops the route',
      prep: { type: 'setRoute', id: 'r-repo-db', route: { via: [{ x: 10, y: 20 }] } },
      op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { edgeStyle: 'orthogonal' } },
      check: (b) => expect('route' in b.relations.find((r) => r.id === 'r-repo-db')!).toBe(false),
    },
    {
      name: "setArrowStyle: naming the shape it already has keeps the corners",
      prep: { type: 'setRoute', id: 'r-repo-db', route: { via: [{ x: 10, y: 20 }] } },
      op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { edgeStyle: 'straight', strokeWidth: 'bold' } },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')!.route).toEqual({ via: [{ x: 10, y: 20 }] }),
    },
    {
      name: 'setLook fillComponents turns the board fill on',
      op: { type: 'setLook', fillComponents: true },
      check: (b) => expect(b.fillComponents).toBe(true),
    },
    {
      name: 'setLook fillComponents false leaves no field',
      op: { type: 'setLook', fillComponents: false },
      check: (b) => expect('fillComponents' in b).toBe(false),
    },
    {
      name: 'setRoute rounds corners and clamps ports to their side',
      op: { type: 'setRoute', id: 'r-repo-db', route: { from: { side: 'right', at: 1.7 }, to: { side: 'top', at: 0.33333 }, via: [{ x: -40.4, y: 12.6 }] } },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')!.route).toEqual({
        from: { side: 'right', at: 1 }, to: { side: 'top', at: 0.333 }, via: [{ x: -40, y: 13 }],
      }),
    },
    {
      name: 'setRoute with nothing in it is no route',
      op: { type: 'setRoute', id: 'r-repo-db', route: { via: [] } },
      check: (b) => expect('route' in b.relations.find((r) => r.id === 'r-repo-db')!).toBe(false),
    },
    {
      name: 'setRoute null hands it back',
      op: { type: 'setRoute', id: 'r-repo-db', route: null },
      check: (b) => expect('route' in b.relations.find((r) => r.id === 'r-repo-db')!).toBe(false),
    },
    {
      name: 'updateRelation sets a colour',
      op: { type: 'updateRelation', id: 'r-repo-db', patch: { color: '#ff8800' } },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')!.color).toBe('#ff8800'),
    },
    {
      name: 'addElement at root',
      op: { type: 'addElement', element: { id: 'n', level: 'context', name: 'N' } },
      check: (b) => expect(b.elements.at(-1)!.id).toBe('n'),
    },
    {
      name: 'addElement inside a parent',
      op: { type: 'addElement', element: { id: 'n', parentId: 'api', level: 'component', name: 'N' } },
      check: (b) => expect(b.elements.find((e) => e.id === 'n')!.parentId).toBe('api'),
    },
    {
      name: 'updateElement renames',
      op: { type: 'updateElement', id: 'api', patch: { name: 'Gateway' } },
      check: (b) => expect(b.elements.find((e) => e.id === 'api')!.name).toBe('Gateway'),
    },
    {
      name: 'updateElement reparents',
      op: { type: 'updateElement', id: 'db', patch: { parentId: 'api', level: 'component' } },
      check: (b) => expect(b.elements.find((e) => e.id === 'db')!.parentId).toBe('api'),
    },
    {
      name: 'moveElement',
      op: { type: 'moveElement', id: 'web', x: 5, y: 6 },
      check: (b) => expect(b.elements.find((e) => e.id === 'web')).toMatchObject({ x: 5, y: 6 }),
    },
    {
      name: 'deleteElement removes the subtree, its relations and workflows',
      op: { type: 'deleteElement', id: 'api' },
      check: (b) => {
        expect(b.elements.map((e) => e.id).sort()).toEqual(['db', 'idp', 'shop', 'web']);
        expect(b.relations).toEqual([]);
        expect(b.workflows).toHaveLength(1);
      },
    },
    {
      name: 'deleteElement drops a workflow entering it',
      op: { type: 'deleteElement', id: 'web' },
      check: (b) => expect(b.workflows).toBeUndefined(),
    },
    {
      name: 'addRelation',
      op: { type: 'addRelation', relation: { id: 'n', from: 'web', to: 'idp' } },
      check: (b) => expect(b.relations.at(-1)!.id).toBe('n'),
    },
    {
      name: 'updateRelation',
      op: { type: 'updateRelation', id: 'r-repo-db', patch: { protocol: 'grpc', mode: 'async' } },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')).toMatchObject({ protocol: 'grpc', mode: 'async' }),
    },
    {
      name: 'deleteRelation',
      op: { type: 'deleteRelation', id: 'r-repo-db' },
      check: (b) => expect(b.relations.some((r) => r.id === 'r-repo-db')).toBe(false),
    },
    {
      name: 'setTransforms on the board',
      op: { type: 'setTransforms', scope: { kind: 'board' }, transforms: [{ id: 't', ops: [{ op: 'log' }] }] },
      check: (b) => expect(b.transforms).toHaveLength(1),
    },
    {
      name: 'setTransforms on an element',
      op: { type: 'setTransforms', scope: { kind: 'element', id: 'ctrl' }, transforms: [{ id: 't', ops: [{ op: 'log' }] }] },
      check: (b) => expect(b.elements.find((e) => e.id === 'ctrl')!.transforms).toHaveLength(1),
    },
    {
      name: 'setTransforms on a relation',
      op: { type: 'setTransforms', scope: { kind: 'relation', id: 'r-repo-db' }, transforms: [{ id: 't', ops: [{ op: 'skip' }] }] },
      check: (b) => expect(b.relations.find((r) => r.id === 'r-repo-db')!.transforms).toHaveLength(1),
    },
    {
      name: 'setTransforms on a workflow',
      op: { type: 'setTransforms', scope: { kind: 'workflow', id: 'w' }, transforms: [{ id: 't', ops: [{ op: 'log' }] }] },
      check: (b) => expect(b.workflows![0].transforms).toHaveLength(1),
    },
    {
      name: 'setTransforms with an empty list clears',
      op: { type: 'setTransforms', scope: { kind: 'board' }, transforms: [] },
      check: (b) => expect(b.transforms).toBeUndefined(),
    },
    {
      name: 'addWorkflow',
      op: { type: 'addWorkflow', workflow: { id: 'w2', name: 'W2', entry: 'ctrl', request: {} } },
      check: (b) => expect(b.workflows).toHaveLength(2),
    },
    {
      name: 'updateWorkflow',
      op: { type: 'updateWorkflow', id: 'w', patch: { seed: 9 } },
      check: (b) => expect(b.workflows![0].seed).toBe(9),
    },
    {
      name: 'deleteWorkflow',
      op: { type: 'deleteWorkflow', id: 'w' },
      check: (b) => expect(b.workflows).toBeUndefined(),
    },
  ];
  it.each(cases)('$name', ({ prep, op, check }) => {
    const before = prep ? applyEdit(fixtureBoard(), prep) : fixtureBoard();
    const snapshot = structuredClone(before);
    check(applyEdit(before, op));
    expect(before, 'input must not be mutated').toEqual(snapshot);
  });
});

describe('applyEdit rejects', () => {
  const cases: { name: string; prep?: EditOp; op: EditOp; want: RegExp }[] = [
    { name: 'empty board name', op: { type: 'renameBoard', name: ' ' }, want: /needs a name/ },
    { name: 'unknown node style', op: { type: 'setNodeStyle', style: 'hex' as never }, want: /unknown node style/ },
    { name: 'unknown layout', op: { type: 'setLook', layout: 'radial' as never }, want: /unknown layout/ },
    { name: 'unknown edge style', op: { type: 'setLook', edgeStyle: 'wavy' as never }, want: /unknown edge style/ },
    { name: 'unknown edge colours', op: { type: 'setLook', edgeColors: 'rainbow' as never }, want: /unknown edge colours/ },
    { name: 'style no arrow', op: { type: 'setArrowStyle', ids: [], look: { strokeWidth: 'bold' } }, want: /no arrow/ },
    { name: 'style a ghost arrow', op: { type: 'setArrowStyle', ids: ['ghost'], look: { strokeWidth: 'bold' } }, want: /no ghost/ },
    { name: 'arrow width unknown', op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { strokeWidth: '9px' as never } }, want: /unknown stroke width/ },
    { name: 'arrow dashes unknown', op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { strokeStyle: 'wavy' as never } }, want: /unknown stroke style/ },
    { name: 'arrow shape unknown', op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { edgeStyle: 'zigzag' as never } }, want: /unknown edge style/ },
    { name: 'arrow start head unknown', op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { startHead: 'diamond' as never } }, want: /unknown arrowhead/ },
    { name: 'arrow end head unknown', op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { endHead: 'x' as never } }, want: /unknown arrowhead/ },
    { name: 'arrow colour injecting css', op: { type: 'setArrowStyle', ids: ['r-repo-db'], look: { color: '#fff;x:y' } }, want: /#rgb or #rrggbb/ },
    { name: 'updateRelation with an unknown head', op: { type: 'updateRelation', id: 'r-repo-db', patch: { endHead: 'x' as never } }, want: /unknown arrowhead/ },
    { name: 'birds-eye on a ghost', op: { type: 'setBirdsEye', id: 'ghost', at: { x: 1, y: 1 } }, want: /no ghost/ },
    { name: 'birds-eye not finite', op: { type: 'setBirdsEye', id: 'api', at: { x: NaN, y: 1 } }, want: /finite/ },
    { name: 'reset with nothing moved', op: { type: 'resetBirdsEye' }, want: /nothing has been moved/ },
    { name: 'box colour not hex', op: { type: 'setBoxColors', ids: ['repo'], fill: 'red' }, want: /#rgb or #rrggbb/ },
    { name: 'box colour injecting css', op: { type: 'setBoxColors', ids: ['repo'], stroke: '#fff;background:url(x)' }, want: /#rgb or #rrggbb/ },
    { name: 'box stroke transparent', op: { type: 'setBoxColors', ids: ['repo'], stroke: 'transparent' }, want: /#rgb or #rrggbb/ },
    { name: 'colour a ghost box', op: { type: 'setBoxColors', ids: ['ghost'], fill: '#fff' }, want: /no ghost/ },
    { name: 'colour no box', op: { type: 'setBoxColors', ids: [], fill: '#fff' }, want: /no box/ },
    { name: 'updateElement with a bad fill', op: { type: 'updateElement', id: 'repo', patch: { fill: 'blue' } }, want: /#rgb or #rrggbb/ },
    { name: 'route on a ghost', op: { type: 'setRoute', id: 'ghost', route: { via: [{ x: 1, y: 1 }] } }, want: /no ghost/ },
    { name: 'route corner not finite', op: { type: 'setRoute', id: 'r-repo-db', route: { via: [{ x: 1, y: Infinity }] } }, want: /finite/ },
    { name: 'route side unknown', op: { type: 'setRoute', id: 'r-repo-db', route: { from: { side: 'middle' as never, at: 0 } } }, want: /unknown side/ },
    { name: 'route port not finite', op: { type: 'setRoute', id: 'r-repo-db', route: { to: { side: 'top', at: NaN } } }, want: /finite position/ },
    {
      name: 'route with too many corners', op: { type: 'setRoute', id: 'r-repo-db', route: { via: Array.from({ length: 65 }, () => ({ x: 0, y: 0 })) } },
      want: /at most 64/,
    },
    { name: 'reset routes with none drawn', op: { type: 'resetRoutes' }, want: /no arrow has been routed/ },
    { name: 'duplicate element', op: { type: 'addElement', element: { id: 'web', level: 'context', name: 'x' } }, want: /already exists/ },
    { name: 'unnamed element', op: { type: 'addElement', element: { id: 'n', level: 'context', name: '' } }, want: /needs a name/ },
    { name: 'missing parent', op: { type: 'addElement', element: { id: 'n', parentId: 'ghost', level: 'code', name: 'n' } }, want: /not on this board/ },
    { name: 'shallower than parent', op: { type: 'addElement', element: { id: 'n', parentId: 'api', level: 'context', name: 'n' } }, want: /cannot sit inside/ },
    { name: 'reparent into own subtree', op: { type: 'updateElement', id: 'shop', patch: { parentId: 'ctrl', level: 'code' } }, want: /inside itself/ },
    { name: 'parent deeper than children', op: { type: 'updateElement', id: 'api', patch: { level: 'code' } }, want: /cannot sit inside a code/ },
    { name: 'update unknown element', op: { type: 'updateElement', id: 'ghost', patch: { name: 'x' } }, want: /no ghost/ },
    { name: 'delete unknown element', op: { type: 'deleteElement', id: 'ghost' }, want: /no ghost/ },
    { name: 'relation to ghost', op: { type: 'addRelation', relation: { id: 'n', from: 'web', to: 'ghost' } }, want: /both ends/ },
    { name: 'self relation', op: { type: 'addRelation', relation: { id: 'n', from: 'web', to: 'web' } }, want: /itself/ },
    { name: 'duplicate relation', op: { type: 'addRelation', relation: { id: 'r-repo-db', from: 'web', to: 'idp' } }, want: /already exists/ },
    {
      name: 'transform id used elsewhere',
      prep: { type: 'setTransforms', scope: { kind: 'board' }, transforms: [{ id: 't', ops: [{ op: 'log' }] }] },
      op: { type: 'setTransforms', scope: { kind: 'element', id: 'web' }, transforms: [{ id: 't', ops: [{ op: 'log' }] }] },
      want: /already used/,
    },
    {
      name: 'transform id twice in one list',
      op: { type: 'setTransforms', scope: { kind: 'board' }, transforms: [{ id: 't' }, { id: 't' }] },
      want: /already used/,
    },
    { name: 'transforms on unknown element', op: { type: 'setTransforms', scope: { kind: 'element', id: 'ghost' }, transforms: [] }, want: /no ghost/ },
    { name: 'workflow at ghost', op: { type: 'addWorkflow', workflow: { id: 'w2', name: 'x', entry: 'ghost', request: {} } }, want: /must start/ },
    { name: 'duplicate workflow', op: { type: 'addWorkflow', workflow: { id: 'w', name: 'x', entry: 'web', request: {} } }, want: /already exists/ },
    { name: 'a fraction for a seed', op: { type: 'updateWorkflow', id: 'w', patch: { seed: 1.5 } }, want: /whole number/ },
    { name: 'a seed past what a number holds', op: { type: 'updateWorkflow', id: 'w', patch: { seed: 1e20 } }, want: /whole number/ },
    { name: 'a workflow left without a name', op: { type: 'updateWorkflow', id: 'w', patch: { name: ' ' } }, want: /needs a name/ },
  ];
  it.each(cases)('$name', ({ prep, op, want }) => {
    const b = prep ? applyEdit(fixtureBoard(), prep) : fixtureBoard();
    expect(() => applyEdit(b, op)).toThrow(EditError);
    expect(() => applyEdit(b, op)).toThrow(want);
  });

  it('replacing a scope may reuse its own transform ids', () => {
    const b = applyEdit(fixtureBoard(), { type: 'setTransforms', scope: { kind: 'board' }, transforms: [{ id: 't', ops: [] }] });
    expect(() => applyEdit(b, { type: 'setTransforms', scope: { kind: 'board' }, transforms: [{ id: 't', name: 'renamed' }] })).not.toThrow();
  });
});

describe('resetBirdsEye', () => {
  it('clears every moved box and nothing else', () => {
    let b = applyEdit(fixtureBoard(), { type: 'setBirdsEye', id: 'api', at: { x: 5, y: 5 } });
    b = applyEdit(b, { type: 'setBirdsEye', id: 'ctrl', at: { x: 1, y: 2 } });
    const reset = applyEdit(b, { type: 'resetBirdsEye' });
    expect(reset.elements.filter((e) => e.birdsEye)).toEqual([]);
    expect(reset.elements.map((e) => e.id)).toEqual(b.elements.map((e) => e.id));
    expect(applyEdit(fixtureBoard(), { type: 'setNodeStyle', style: 'card' }).elements).toEqual(reset.elements);
  });
});

describe('history', () => {
  const rename = (name: string): EditOp => ({ type: 'renameBoard', name });

  type Step = 'commit' | 'undo' | 'redo';
  const cases: { name: string; steps: [Step, string?][]; present: string; past: number; future: number }[] = [
    { name: 'commit pushes', steps: [['commit', 'A'], ['commit', 'B']], present: 'B', past: 2, future: 0 },
    { name: 'undo steps back', steps: [['commit', 'A'], ['commit', 'B'], ['undo']], present: 'A', past: 1, future: 1 },
    { name: 'redo steps forward', steps: [['commit', 'A'], ['undo'], ['redo']], present: 'A', past: 1, future: 0 },
    { name: 'commit after undo clears future', steps: [['commit', 'A'], ['undo'], ['commit', 'C']], present: 'C', past: 1, future: 0 },
    { name: 'undo at start is a no-op', steps: [['undo']], present: 'Fixture', past: 0, future: 0 },
    { name: 'redo at end is a no-op', steps: [['commit', 'A'], ['redo']], present: 'A', past: 1, future: 0 },
  ];
  it.each(cases)('$name', ({ steps, present, past, future }) => {
    let h = startHistory(fixtureBoard());
    for (const [s, arg] of steps) {
      h = s === 'commit' ? commit(h, rename(arg!)) : s === 'undo' ? undo(h) : redo(h);
    }
    expect(h.present.name).toBe(present);
    expect(h.past).toHaveLength(past);
    expect(h.future).toHaveLength(future);
  });

  it('coalesces a drag into one undo step', () => {
    let h = startHistory(fixtureBoard());
    for (let x = 0; x < 10; x++) h = commit(h, { type: 'moveElement', id: 'web', x, y: 0 }, 'drag:web');
    expect(h.past).toHaveLength(1);
    h = undo(h);
    expect(h.present.elements.find((e) => e.id === 'web')!.x).toBeUndefined();
  });

  it(`keeps at most ${HISTORY_LIMIT} steps`, () => {
    let h = startHistory(fixtureBoard());
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = commit(h, rename(`n${i}`));
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });

  // A radio clicked while already checked sends what the board already says.
  const same: { name: string; op: EditOp }[] = [
    { name: 'the node style drawn', op: { type: 'setNodeStyle', style: 'card' } },
    { name: 'the layout in use', op: { type: 'setLook', layout: 'grid', fillComponents: false } },
    { name: 'the default colour of a box with none', op: { type: 'setBoxColors', ids: ['web'], fill: null } },
    { name: 'the default look of a plain arrow', op: { type: 'setArrowStyle', ids: ['r-web-ctrl'], look: { color: null, strokeWidth: 'thin' } } },
    { name: 'the name it has', op: { type: 'updateElement', id: 'web', patch: { name: 'Web', technology: undefined } } },
  ];
  it.each(same)('$name is not a step, and keeps the redo', ({ op }) => {
    const h = undo(commit(startHistory(fixtureBoard()), rename('A')));
    const after = commit(h, op);
    expect(after.past).toBe(h.past);
    expect(after.future).toBe(h.future);
    expect(after.present).toEqual(h.present);
  });

  it('a rejected edit leaves history untouched', () => {
    const h = startHistory(fixtureBoard());
    expect(() => commit(h, rename(''))).toThrow(EditError);
    expect(h.past).toHaveLength(0);
  });
});

describe('resetRoutes', () => {
  it('hands every hand-drawn arrow back, and nothing else', () => {
    let b = applyEdit(fixtureBoard(), { type: 'setRoute', id: 'r-repo-db', route: { via: [{ x: 1, y: 2 }] } });
    b = applyEdit(b, { type: 'setRoute', id: 'r-web-ctrl', route: { from: { side: 'left', at: 0.5 } } });
    const after = applyEdit(b, { type: 'resetRoutes' });
    expect(after.relations.some((r) => r.route)).toBe(false);
    expect(after.relations.map(({ route: _, ...r }) => r)).toEqual(b.relations.map(({ route: _, ...r }) => r));
  });
});
