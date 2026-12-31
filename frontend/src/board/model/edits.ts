// Every change to a board is an EditOp applied by this pure reducer. The
// store keeps a History of Boards, so undo and redo are moving between
// values already computed, and the repo persists whichever is current.
import type {
  ArrowHead, Board, BoardElement, BoardLayout, BoardRelation, BoardRoute, BoxColors, BoxSide, EdgeColors, EdgeStyle, NodeStyle,
  StrokeStyle, StrokeWidth, Transform, Workflow,
} from '../../types';
import { EditError, must } from './editError';
import { buildHierarchy, isUnder, levelIndex, subtreeIds, type Hierarchy } from './hierarchy';
import { sameData } from './sameData';
import { sameScope, type Scope } from './scope';
import { checkTotals, deleteVersion, everyTransforms, newVersion, pruneStored, renameVersion, switchVersion, takenIds } from './versions';

export { EditError };

export type ElementPatch = Partial<Omit<BoardElement, 'id' | 'transforms'>>;
export type RelationPatch = Partial<Omit<BoardRelation, 'id' | 'transforms'>>;
export type WorkflowPatch = Partial<Omit<Workflow, 'id' | 'transforms'>>;

export type EditOp =
  | { type: 'renameBoard'; name: string; description?: string }
  | { type: 'setNodeStyle'; style: NodeStyle }
  /** Board-wide drawing choices; each one given replaces the current. */
  | { type: 'setLook'; layout?: BoardLayout; edgeStyle?: EdgeStyle; edgeColors?: EdgeColors; fillComponents?: boolean }
  /** A box moved in the bird's-eye view, inside its parent; null hands it back to the layout. */
  | { type: 'setBirdsEye'; id: string; at: { x: number; y: number } | null }
  /** Every box back to where the layout puts it. */
  | { type: 'resetBirdsEye' }
  /** Routes an arrow by hand; null hands it back to the automatic route. */
  | { type: 'setRoute'; id: string; route: BoardRoute | null }
  /** Hands every hand-routed arrow back to the automatic route. */
  | { type: 'resetRoutes' }
  /**
   * Colours some boxes: each colour given replaces theirs, null hands it
   * back to the board's fill (or the theme's), and a colour left out is kept.
   */
  | { type: 'setBoxColors'; ids: string[]; fill?: string | null; stroke?: string | null }
  | { type: 'addElement'; element: BoardElement }
  /** Several boxes and the connections among them at once: a copy of a box. */
  | { type: 'addElements'; elements: BoardElement[]; relations: BoardRelation[] }
  | { type: 'updateElement'; id: string; patch: ElementPatch }
  | { type: 'moveElement'; id: string; x: number; y: number }
  | { type: 'deleteElement'; id: string }
  | { type: 'addRelation'; relation: BoardRelation }
  | { type: 'updateRelation'; id: string; patch: RelationPatch }
  /**
   * How some arrows are drawn, Excalidraw style. Each field given replaces
   * theirs; a default (thin, no start head, a triangle at the end) or null
   * is stored as the field's absence, which also hands the colour back to
   * the protocol's, the dashes back to the mode's and the shape back to the
   * board's.
   */
  | { type: 'setArrowStyle'; ids: string[]; look: ArrowLook }
  | { type: 'deleteRelation'; id: string }
  | { type: 'setTransforms'; scope: Scope; transforms: Transform[] }
  | { type: 'addWorkflow'; workflow: Workflow }
  | { type: 'updateWorkflow'; id: string; patch: WorkflowPatch }
  | { type: 'deleteWorkflow'; id: string }
  /** A component's versions; see versions.ts. */
  | { type: 'newVersion'; id: string }
  | { type: 'switchVersion'; id: string; name: string }
  /** Renames the version drawn. */
  | { type: 'renameVersion'; id: string; name: string }
  /** Deletes the version drawn and draws the one before it. */
  | { type: 'deleteVersion'; id: string };

export interface ArrowLook {
  color?: string | null;
  strokeWidth?: StrokeWidth | 'thin';
  strokeStyle?: StrokeStyle | null;
  edgeStyle?: EdgeStyle | null;
  startHead?: ArrowHead;
  endHead?: ArrowHead;
}

export const STROKE_WIDTHS: readonly StrokeWidth[] = ['bold', 'extra'];
export const STROKE_STYLES: readonly StrokeStyle[] = ['solid', 'dashed', 'dotted'];
export const ARROW_HEADS: readonly ArrowHead[] = ['none', 'arrow', 'triangle', 'dot', 'bar'];

/** Checks an arrow's look fields: they pick dashes and shapes, so only known values pass. */
function checkLook(r: Partial<BoardRelation>) {
  must(!r.color || HEX_COLOR.test(r.color), `a colour is #rgb or #rrggbb, not ${r.color}`);
  must(!r.strokeWidth || STROKE_WIDTHS.includes(r.strokeWidth), `unknown stroke width ${r.strokeWidth}`);
  must(!r.strokeStyle || STROKE_STYLES.includes(r.strokeStyle), `unknown stroke style ${r.strokeStyle}`);
  must(!r.edgeStyle || EDGE_STYLES.includes(r.edgeStyle), `unknown edge style ${r.edgeStyle}`);
  for (const h of [r.startHead, r.endHead]) must(!h || ARROW_HEADS.includes(h), `unknown arrowhead ${h}`);
}

/** Applies a look to one relation; defaults become absences. */
function restyle(r: BoardRelation, look: ArrowLook): BoardRelation {
  const out: BoardRelation = { ...r };
  const put = <K extends keyof BoardRelation>(k: K, v: BoardRelation[K] | null | undefined, unset?: unknown) => {
    if (v === undefined) return;
    if (v === null || v === unset) delete out[k];
    else out[k] = v;
  };
  put('color', look.color === undefined || look.color === null ? look.color : look.color.toLowerCase());
  put('strokeWidth', look.strokeWidth as StrokeWidth | undefined, 'thin');
  put('strokeStyle', look.strokeStyle);
  put('edgeStyle', look.edgeStyle);
  put('startHead', look.startHead, 'none');
  put('endHead', look.endHead, 'triangle');
  return out;
}

export const BOX_SIDES: readonly BoxSide[] = ['left', 'right', 'top', 'bottom'];
/** Matches board.MaxVia in Go. */
export const MAX_VIA = 64;

/**
 * Matches board.MaxCoord in Go: the furthest a bird's-eye position or a
 * route corner may sit. An edit is clamped to it, so a drag can never store
 * a board that export then refuses.
 */
export const MAX_COORD = 1_000_000;
const coord = (v: number) => Math.min(MAX_COORD, Math.max(-MAX_COORD, Math.round(v)));

/**
 * A route as the board keeps it: sides checked, positions along a side
 * clamped to it, corners finite, rounded, within MAX_COORD and bounded in number. A route
 * with nothing left in it is no route at all (null).
 */
function cleanRoute(r: BoardRoute): BoardRoute | null {
  const out: BoardRoute = {};
  for (const end of ['from', 'to'] as const) {
    const p = r[end];
    if (!p) continue;
    must(BOX_SIDES.includes(p.side), `unknown side ${p.side}`);
    must(Number.isFinite(p.at), 'a port needs a finite position');
    out[end] = { side: p.side, at: Math.round(Math.min(1, Math.max(0, p.at)) * 1000) / 1000 };
  }
  if (r.via?.length) {
    must(r.via.length <= MAX_VIA, `an arrow can have at most ${MAX_VIA} corners`);
    must(r.via.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), 'corners need finite x and y');
    out.via = r.via.map((p) => ({ x: coord(p.x), y: coord(p.y) }));
  }
  return out.from || out.to || out.via ? out : null;
}

/** Matches board.colorRe in Go. */
export const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** A fill that draws no background at all, unlike no fill (the theme's or the component's). */
export const TRANSPARENT = 'transparent';
export const isFill = (v: string) => v === TRANSPARENT || HEX_COLOR.test(v);
/** Whether a fill paints something. */
export const isSolid = (fill: string | undefined) => !!fill && fill !== TRANSPARENT;

/** Applies a colour change to a pair: given replaces, null clears, absent keeps. */
function recolor<T extends BoxColors>(c: T, op: { fill?: string | null; stroke?: string | null }): T {
  const out = { ...c };
  for (const k of ['fill', 'stroke'] as const) {
    const v = op[k];
    if (v === undefined) continue;
    must(v === null || (k === 'fill' ? isFill(v) : HEX_COLOR.test(v)), `a colour is #rgb or #rrggbb, not ${v}`);
    if (v === null) delete out[k];
    else out[k] = v.toLowerCase();
  }
  return out;
}

export const LAYOUTS: readonly BoardLayout[] = ['grid', 'layered-lr', 'layered-tb'];
export const EDGE_STYLES: readonly EdgeStyle[] = ['straight', 'orthogonal', 'curved', 'bus'];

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

function checkParent(h: Hierarchy, el: BoardElement) {
  if (!el.parentId) return;
  const parent = h.byId.get(el.parentId);
  must(parent, `parent ${el.parentId} is not on this board`);
  must(el.parentId !== el.id && !isUnder(h, el.parentId, el.id), `${el.name} cannot sit inside itself`);
  must(levelIndex(el.level) >= levelIndex(parent.level), `a ${el.level} cannot sit inside a ${parent.level}`);
}

/** Adds boxes and arrows together: each id new, every end and parent there. */
function addElements(b: Board, elements: BoardElement[], relations: BoardRelation[]): Board {
  must(elements.length > 0, 'no box to add');
  const taken = takenIds(b);
  const claim = (ids: Set<string>, id: string, what: string) => {
    must(!ids.has(id), `${what} ${id} already exists`);
    ids.add(id);
  };
  const claimTransforms = (list?: Transform[]) => list?.forEach((t) => claim(taken.transforms, t.id, 'transform'));
  for (const el of elements) {
    claim(taken.elements, el.id, 'element');
    must(el.name.trim(), 'an element needs a name');
    claimTransforms(el.transforms);
  }
  const next = { ...b, elements: [...b.elements, ...elements], relations: [...b.relations, ...relations] };
  const h = buildHierarchy(next.elements);
  for (const el of elements) checkParent(h, el);
  for (const r of relations) {
    claim(taken.relations, r.id, 'relation');
    must(h.byId.has(r.from) && h.byId.has(r.to), 'both ends of a relation must be on this board');
    must(r.from !== r.to, 'an element cannot connect to itself');
    checkLook(r);
    claimTransforms(r.transforms);
  }
  checkTotals(next);
  return next;
}

export function applyEdit(b: Board, op: EditOp): Board {
  switch (op.type) {
    case 'renameBoard':
      must(op.name.trim(), 'a board needs a name');
      // Not given, the description stays; given empty, it goes.
      return { ...b, name: op.name, description: 'description' in op ? op.description : b.description };

    case 'setNodeStyle': {
      must(op.style === 'card' || op.style === 'icon', `unknown node style ${op.style}`);
      const { nodeStyle: _, ...rest } = b;
      // 'card' is the default, so it is stored as the field's absence.
      return op.style === 'card' ? rest : { ...rest, nodeStyle: op.style };
    }

    case 'setLook': {
      // Defaults are stored as the field's absence, like nodeStyle.
      const next: Board = { ...b };
      if (op.layout !== undefined) {
        must(LAYOUTS.includes(op.layout), `unknown layout ${op.layout}`);
        if (op.layout === 'grid') delete next.layout;
        else next.layout = op.layout;
      }
      if (op.edgeStyle !== undefined) {
        must(EDGE_STYLES.includes(op.edgeStyle), `unknown edge style ${op.edgeStyle}`);
        if (op.edgeStyle === 'straight') delete next.edgeStyle;
        else next.edgeStyle = op.edgeStyle;
      }
      if (op.edgeColors !== undefined) {
        must(op.edgeColors === 'protocol' || op.edgeColors === 'plain', `unknown edge colours ${op.edgeColors}`);
        if (op.edgeColors === 'protocol') delete next.edgeColors;
        else next.edgeColors = op.edgeColors;
      }
      // Kept either way: unset means the box style's default, not off.
      if (op.fillComponents !== undefined) next.fillComponents = op.fillComponents;
      return next;
    }

    case 'setBirdsEye': {
      const at = op.at;
      must(!at || (Number.isFinite(at.x) && Number.isFinite(at.y)), 'a position needs finite x and y');
      return {
        ...b,
        elements: replaceWhere(b.elements, op.id, (e) => {
          const { birdsEye: _, ...rest } = e;
          // Negative is above or left of the frame's content: the frame
          // grows that way to hold it.
          return at ? { ...rest, birdsEye: { x: coord(at.x), y: coord(at.y) } } : rest;
        }),
      };
    }

    case 'setRoute': {
      must(b.relations.some((r) => r.id === op.id), `no ${op.id} on this board`);
      const route = op.route && cleanRoute(op.route);
      return {
        ...b,
        relations: replaceWhere(b.relations, op.id, (r) => {
          const { route: _, ...rest } = r;
          return route ? { ...rest, route } : rest;
        }),
      };
    }

    case 'resetRoutes':
      must(b.relations.some((r) => r.route), 'no arrow has been routed by hand');
      return {
        ...b,
        relations: b.relations.map((r) => {
          if (!r.route) return r;
          const { route: _, ...rest } = r;
          return rest;
        }),
      };

    case 'resetBirdsEye':
      must(b.elements.some((e) => e.birdsEye), 'nothing has been moved in the bird\'s-eye view');
      return {
        ...b,
        elements: b.elements.map((e) => {
          if (!e.birdsEye) return e;
          const { birdsEye: _, ...rest } = e;
          return rest;
        }),
      };

    case 'addElement': {
      const el = op.element;
      must(!takenIds(b).elements.has(el.id), `element ${el.id} already exists`);
      must(el.name.trim(), 'an element needs a name');
      checkParent(buildHierarchy(b.elements), el);
      return { ...b, elements: [...b.elements, el] };
    }

    case 'addElements':
      return addElements(b, op.elements, op.relations);

    case 'setBoxColors': {
      must(op.ids.length > 0, 'no box to colour');
      const ids = new Set(op.ids);
      for (const id of ids) must(b.elements.some((e) => e.id === id), `no ${id} on this board`);
      return { ...b, elements: b.elements.map((e) => (ids.has(e.id) ? recolor(e, op) : e)) };
    }

    case 'updateElement': {
      const elements = replaceWhere(b.elements, op.id, (e) => ({ ...e, ...op.patch }));
      const el = elements.find((e) => e.id === op.id)!;
      must(!el.fill || isFill(el.fill), `a colour is #rgb or #rrggbb, not ${el.fill}`);
      must(!el.stroke || HEX_COLOR.test(el.stroke), `a colour is #rgb or #rrggbb, not ${el.stroke}`);
      must(el.name.trim(), 'an element needs a name');
      checkParent(buildHierarchy(b.elements), el);
      // Children may not end up shallower than their newly-deeper parent, in
      // any version: a stored one is checked (and drawn) like the board.
      const inside = [{ where: '', elements: b.elements }, ...(el.versions ?? []).map((v) => ({ where: `in ${v.name}, `, elements: v.elements ?? [] }))];
      for (const { where, elements: kids } of inside) {
        for (const c of kids.filter((c) => c.parentId === el.id)) {
          must(levelIndex(c.level) >= levelIndex(el.level), `${where}${c.name} is a ${c.level} and cannot sit inside a ${el.level}`);
        }
      }
      return { ...b, elements };
    }

    case 'moveElement':
      return { ...b, elements: replaceWhere(b.elements, op.id, (e) => ({ ...e, x: op.x, y: op.y })) };

    case 'deleteElement': {
      must(b.elements.some((e) => e.id === op.id), `no ${op.id} on this board`);
      const gone = subtreeIds(buildHierarchy(b.elements), op.id);
      const workflows = (b.workflows ?? []).filter((w) => !gone.has(w.entry));
      // Its versions go with it; other boxes' stored versions may point at it.
      return pruneStored({
        ...b,
        elements: b.elements.filter((e) => !gone.has(e.id)),
        relations: b.relations.filter((r) => !gone.has(r.from) && !gone.has(r.to)),
        workflows: workflows.length ? workflows : undefined,
      });
    }

    case 'addRelation': {
      const r = op.relation;
      must(!takenIds(b).relations.has(r.id), `relation ${r.id} already exists`);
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
      // The colour is drawn and shown in the legend's inline style: never trusted.
      checkLook(r);
      return { ...b, relations };
    }

    case 'setArrowStyle': {
      must(op.ids.length > 0, 'no arrow to style');
      const ids = new Set(op.ids);
      for (const id of ids) must(b.relations.some((r) => r.id === id), `no ${id} on this board`);
      const { strokeWidth: w, ...rest } = op.look;
      checkLook({ ...rest, color: op.look.color ?? undefined, strokeStyle: op.look.strokeStyle ?? undefined,
        edgeStyle: op.look.edgeStyle ?? undefined, strokeWidth: w === 'thin' ? undefined : w });
      const shapeOf = (r: BoardRelation) => r.edgeStyle ?? b.edgeStyle ?? 'straight';
      return {
        ...b,
        relations: b.relations.map((r) => {
          if (!ids.has(r.id)) return r;
          const next = restyle(r, op.look);
          // A corner means something different in each shape (an elbow's
          // bend is not a point a curve should pass through), so a new shape
          // starts from its own path; where the ends were pinned stays.
          if (shapeOf(next) !== shapeOf(r) && r.route?.via?.length) {
            const { via: _, ...ends } = r.route;
            if (ends.from || ends.to) next.route = ends;
            else delete next.route;
          }
          return next;
        }),
      };
    }

    case 'deleteRelation':
      must(b.relations.some((r) => r.id === op.id), `no ${op.id} on this board`);
      return { ...b, relations: b.relations.filter((r) => r.id !== op.id) };

    case 'setTransforms': {
      // A stored version of this same owner may hold the id: it is its earlier self.
      const taken = new Set(everyTransforms(b).filter((l) => !sameScope(l.on, op.scope))
        .flatMap((l) => l.transforms.map((t) => t.id)));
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
      must(!takenIds(b).workflows.has(w.id), `workflow ${w.id} already exists`);
      must(b.elements.some((e) => e.id === w.entry), 'a workflow must start at an element on this board');
      return { ...b, workflows: [...(b.workflows ?? []), w] };
    }

    case 'updateWorkflow': {
      // The database column and Go's model are 64-bit integers: anything else
      // would stop the whole board from saving.
      must(op.patch.seed === undefined || Number.isSafeInteger(op.patch.seed), 'a seed is a whole number');
      // As for a box: a board file holds no unnamed one.
      must(op.patch.name === undefined || op.patch.name.trim(), 'a workflow needs a name');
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

    case 'newVersion':
      return newVersion(b, op.id);
    case 'switchVersion':
      return switchVersion(b, op.id, op.name);
    case 'renameVersion':
      return renameVersion(b, op.id, op.name);
    case 'deleteVersion':
      return deleteVersion(b, op.id);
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
  // A click on what is already chosen is no step, and must not drop the redo.
  // present is still the new object, so a field that tidied its text redraws.
  if (sameData(h.present, next)) return { ...h, present: next };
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
