// Every change to a board is an EditOp applied by this pure reducer. The
// store keeps a History of Boards, so undo and redo are moving between
// values already computed, and the repo persists whichever is current.
import type { Board, BoardElement, BoardRelation, NodeStyle, Transform, Workflow } from '../../types';
import { buildHierarchy, isUnder, levelIndex, subtreeIds } from './hierarchy';
import type { Scope } from './scope';

export type ElementPatch = Partial<Omit<BoardElement, 'id' | 'transforms'>>;
export type RelationPatch = Partial<Omit<BoardRelation, 'id' | 'transforms'>>;
export type WorkflowPatch = Partial<Omit<Workflow, 'id' | 'transforms'>>;

export type EditOp =
  | { type: 'renameBoard'; name: string; description?: string }
  | { type: 'setNodeStyle'; style: NodeStyle }
  | { type: 'addElement'; element: BoardElement }
  | { type: 'updateElement'; id: string; patch: ElementPatch }
  | { type: 'moveElement'; id: string; x: number; y: number }
  | { type: 'deleteElement'; id: string }
  | { type: 'addRelation'; relation: BoardRelation }
  | { type: 'updateRelation'; id: string; patch: RelationPatch }
  | { type: 'deleteRelation'; id: string }
  | { type: 'setTransforms'; scope: Scope; transforms: Transform[] }
  | { type: 'addWorkflow'; workflow: Workflow }
  | { type: 'updateWorkflow'; id: string; patch: WorkflowPatch }
  | { type: 'deleteWorkflow'; id: string };

export class EditError extends Error {}

function must(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new EditError(msg);
}

function replaceWhere<T extends { id: string }>(list: readonly T[], id: string, f: (x: T) => T): T[] {
  let found = false;
  const out = list.map((x) => {
    if (x.id !== id) return x;
    found = true;
    return f(x);
  });
  must(found, `no ${id} on this board`);
  return out;
}

/** Every transform id on the board except those at `except`. */
function transformIds(b: Board, except?: Scope): Set<string> {
  const ids = new Set<string>();
  const add = (ts: Transform[] | undefined, here: Scope) => {
    if (except && except.kind === here.kind && (here.kind === 'board' || (except as { id: string }).id === (here as { id: string }).id)) return;
    for (const t of ts ?? []) ids.add(t.id);
  };
  add(b.transforms, { kind: 'board' });
  for (const e of b.elements) add(e.transforms, { kind: 'element', id: e.id });
  for (const r of b.relations) add(r.transforms, { kind: 'relation', id: r.id });
  for (const w of b.workflows ?? []) add(w.transforms, { kind: 'workflow', id: w.id });
  return ids;
}

function checkParent(b: Board, el: BoardElement) {
  if (!el.parentId) return;
  const h = buildHierarchy(b.elements);
  const parent = h.byId.get(el.parentId);
  must(parent, `parent ${el.parentId} is not on this board`);
  must(el.parentId !== el.id && !isUnder(h, el.parentId, el.id), `${el.name} cannot sit inside itself`);
  must(levelIndex(el.level) >= levelIndex(parent.level), `a ${el.level} cannot sit inside a ${parent.level}`);
}

export function applyEdit(b: Board, op: EditOp): Board {
  switch (op.type) {
    case 'renameBoard':
      must(op.name.trim(), 'a board needs a name');
      return { ...b, name: op.name, description: op.description ?? b.description };

    case 'setNodeStyle': {
      must(op.style === 'card' || op.style === 'icon', `unknown node style ${op.style}`);
      const { nodeStyle: _, ...rest } = b;
      // 'card' is the default, so it is stored as the field's absence.
      return op.style === 'card' ? rest : { ...rest, nodeStyle: op.style };
    }

    case 'addElement': {
      const el = op.element;
      must(!b.elements.some((e) => e.id === el.id), `element ${el.id} already exists`);
      must(el.name.trim(), 'an element needs a name');
      checkParent(b, el);
      return { ...b, elements: [...b.elements, el] };
    }

    case 'updateElement': {
      const elements = replaceWhere(b.elements, op.id, (e) => ({ ...e, ...op.patch }));
      const el = elements.find((e) => e.id === op.id)!;
      must(el.name.trim(), 'an element needs a name');
      checkParent({ ...b, elements: b.elements }, el);
      // Children may not end up shallower than their newly-deeper parent.
      for (const c of b.elements.filter((c) => c.parentId === el.id)) {
        must(levelIndex(c.level) >= levelIndex(el.level), `${c.name} is a ${c.level} and cannot sit inside a ${el.level}`);
      }
      return { ...b, elements };
    }

    case 'moveElement':
      return { ...b, elements: replaceWhere(b.elements, op.id, (e) => ({ ...e, x: op.x, y: op.y })) };

    case 'deleteElement': {
      must(b.elements.some((e) => e.id === op.id), `no ${op.id} on this board`);
      const gone = subtreeIds(buildHierarchy(b.elements), op.id);
      const workflows = (b.workflows ?? []).filter((w) => !gone.has(w.entry));
      return {
        ...b,
        elements: b.elements.filter((e) => !gone.has(e.id)),
        relations: b.relations.filter((r) => !gone.has(r.from) && !gone.has(r.to)),
        workflows: workflows.length ? workflows : undefined,
      };
    }

    case 'addRelation': {
      const r = op.relation;
      must(!b.relations.some((x) => x.id === r.id), `relation ${r.id} already exists`);
      const ids = new Set(b.elements.map((e) => e.id));
      must(ids.has(r.from) && ids.has(r.to), 'both ends of a relation must be on this board');
      must(r.from !== r.to, 'an element cannot connect to itself');
      return { ...b, relations: [...b.relations, r] };
    }

    case 'updateRelation': {
      const relations = replaceWhere(b.relations, op.id, (r) => ({ ...r, ...op.patch }));
      const r = relations.find((x) => x.id === op.id)!;
      const ids = new Set(b.elements.map((e) => e.id));
      must(ids.has(r.from) && ids.has(r.to), 'both ends of a relation must be on this board');
      must(r.from !== r.to, 'an element cannot connect to itself');
      return { ...b, relations };
    }

    case 'deleteRelation':
      must(b.relations.some((r) => r.id === op.id), `no ${op.id} on this board`);
      return { ...b, relations: b.relations.filter((r) => r.id !== op.id) };

    case 'setTransforms': {
      const taken = transformIds(b, op.scope);
      const own = new Set<string>();
      for (const t of op.transforms) {
        must(!taken.has(t.id) && !own.has(t.id), `transform id ${t.id} is already used`);
        own.add(t.id);
      }
      const ts = op.transforms.length ? op.transforms : undefined;
      switch (op.scope.kind) {
        case 'board':
          return { ...b, transforms: ts };
        case 'element': {
          const id = op.scope.id;
          return { ...b, elements: replaceWhere(b.elements, id, (e) => ({ ...e, transforms: ts })) };
        }
        case 'relation': {
          const id = op.scope.id;
          return { ...b, relations: replaceWhere(b.relations, id, (r) => ({ ...r, transforms: ts })) };
        }
        case 'workflow': {
          const id = op.scope.id;
          return { ...b, workflows: replaceWhere(b.workflows ?? [], id, (w) => ({ ...w, transforms: ts })) };
        }
      }
      break;
    }

    case 'addWorkflow': {
      const w = op.workflow;
      must(!(b.workflows ?? []).some((x) => x.id === w.id), `workflow ${w.id} already exists`);
      must(b.elements.some((e) => e.id === w.entry), 'a workflow must start at an element on this board');
      return { ...b, workflows: [...(b.workflows ?? []), w] };
    }

    case 'updateWorkflow': {
      const workflows = replaceWhere(b.workflows ?? [], op.id, (w) => ({ ...w, ...op.patch }));
      const w = workflows.find((x) => x.id === op.id)!;
      must(b.elements.some((e) => e.id === w.entry), 'a workflow must start at an element on this board');
      return { ...b, workflows };
    }

    case 'deleteWorkflow': {
      must((b.workflows ?? []).some((w) => w.id === op.id), `no ${op.id} on this board`);
      const workflows = (b.workflows ?? []).filter((w) => w.id !== op.id);
      return { ...b, workflows: workflows.length ? workflows : undefined };
    }
  }
  throw new EditError(`unknown edit ${(op as { type: string }).type}`);
}

// ── History ─────────────────────────────────────────────────────────────

export interface History {
  past: Board[];
  present: Board;
  future: Board[];
  /** Consecutive commits with the same key replace rather than push (a drag). */
  lastKey?: string;
}

export const HISTORY_LIMIT = 100;

export function startHistory(b: Board): History {
  return { past: [], present: b, future: [] };
}

export function commit(h: History, op: EditOp, coalesceKey?: string): History {
  const next = applyEdit(h.present, op);
  if (coalesceKey && coalesceKey === h.lastKey) {
    return { ...h, present: next, future: [] };
  }
  return {
    past: [...h.past, h.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    lastKey: coalesceKey,
  };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1],
    future: [h.present, ...h.future],
  };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return {
    past: [...h.past, h.present],
    present: h.future[0],
    future: h.future.slice(1),
  };
}
