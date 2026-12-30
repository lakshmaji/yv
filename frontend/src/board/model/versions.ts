// Versions of a component: the box's details, what is inside it, the
// connections it makes and the workflows that start inside. The drawn version
// is the board itself; the others are kept on the box, so they travel with it
// through undo, the database and a board file. Arrows into the box itself are
// not part of a version: whatever calls it keeps calling it. Pure.
import type { Board, BoardElement, BoardRelation, ComponentVersion, Transform, VersionedComponent, Workflow } from '../../types';
import { must } from './editError';
import { buildHierarchy, subtreeIds } from './hierarchy';
import { MAX_FIELD } from './limits';
import type { Scope } from './scope';

/** What a box's only version is called. */
export const FIRST_VERSION = 'version 1';
/** Matches board.MaxVersions in Go. */
export const MAX_VERSIONS = 20;
/** Match board.Max* in Go, which counts what stored versions hold too. */
const MAX_ELEMENTS = 2000;
const MAX_RELATIONS = 5000;
const MAX_WORKFLOWS = 200;

/** The name of the version drawn. */
export const versionName = (e: BoardElement): string => e.versionName || FIRST_VERSION;

/** The version to show on a box: null while "version 1" is all it has. */
export const shownVersion = (e: BoardElement): string | null =>
  e.versionName || (e.versions?.length ?? 0) > 1 ? versionName(e) : null;

/** Every version's name, oldest first. */
export const versionNames = (e: BoardElement): string[] => e.versions?.map((v) => v.name) ?? [versionName(e)];

/** Drops undefined keys, so a board equals one that never had them. */
function compact<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

const nonEmpty = <T>(list: T[]): T[] | undefined => (list.length ? list : undefined);

/** The box's own details, which every version keeps its copy of. */
function detailsOf(e: BoardElement): VersionedComponent {
  const { name, description, technology, catalogId, props, fill, stroke, corners, transforms } = e;
  return compact({ name, description, technology, catalogId, props, fill, stroke, corners, transforms });
}

/** e drawn with d; its id, parent, level and position stay. */
function withDetails(e: BoardElement, d: VersionedComponent): BoardElement {
  const { name: _n, description: _d, technology: _t, catalogId: _c, props: _p, fill: _f, stroke: _s, corners: _k, transforms: _x, ...place } = e;
  return { ...place, ...d };
}

function find(b: Board, id: string): BoardElement {
  const e = b.elements.find((x) => x.id === id);
  must(e, `no ${id} on this board`);
  return e;
}

const replace = (b: Board, el: BoardElement): Board => ({ ...b, elements: b.elements.map((x) => (x.id === el.id ? el : x)) });

const listed = (e: BoardElement): ComponentVersion[] => e.versions ?? [{ name: versionName(e) }];

/** The drawn version of e as it is stored, and the board without its contents. */
function takeOut(b: Board, e: BoardElement): { rest: Board; version: ComponentVersion } {
  const inner = subtreeIds(buildHierarchy(b.elements), e.id);
  inner.delete(e.id);
  const owns = (r: BoardRelation) => r.from === e.id || inner.has(r.from) || inner.has(r.to);
  const starts = (w: Workflow) => inner.has(w.entry);
  const version = compact<ComponentVersion>({
    name: versionName(e),
    component: detailsOf(e),
    elements: nonEmpty(b.elements.filter((x) => inner.has(x.id))),
    relations: nonEmpty(b.relations.filter(owns)),
    workflows: nonEmpty((b.workflows ?? []).filter(starts)),
  });
  const rest = compact<Board>({
    ...b,
    elements: b.elements.filter((x) => !inner.has(x.id)),
    relations: b.relations.filter((r) => !owns(r)),
    workflows: nonEmpty((b.workflows ?? []).filter((w) => !starts(w))),
  });
  return { rest, version };
}

/**
 * Rewrites every stored version at any depth, inner ones first; what f leaves
 * alone stays the same object.
 */
function mapStored(elements: BoardElement[], f: (v: ComponentVersion, box: BoardElement) => ComponentVersion): BoardElement[] {
  let changed = false;
  const out = elements.map((e) => {
    let touched = false;
    const versions = e.versions?.map((v) => {
      if (!v.component) return v;
      const inner = v.elements && mapStored(v.elements, f);
      const next = f(inner === v.elements ? v : { ...v, elements: inner }, e);
      touched ||= next !== v;
      return next;
    });
    if (!touched) return e;
    changed = true;
    return { ...e, versions };
  });
  return changed ? out : elements;
}

/**
 * Keeps r with a stored version that can draw it: one holding `missing`, whose
 * box `other` is in or outside (Go refuses anything else). r is dropped only
 * when no version can hold it: its `missing` end was deleted here.
 */
function keepWith(b: Board, r: BoardRelation, missing: string, other: string): Board {
  const parents = new Map(everyElement(b.elements).map((e) => [e.id, e.parentId]));
  const within = (id: string, box: string) => {
    let p: string | undefined = id;
    for (let n = 0; p && n <= parents.size; n++, p = parents.get(p)) if (p === box) return true;
    return false;
  };
  let kept = false;
  const elements = mapStored(b.elements, (v, box) => {
    if (kept || !v.elements?.some((x) => x.id === missing)) return v;
    if (within(other, box.id) && other !== box.id && !v.elements.some((x) => x.id === other)) return v;
    kept = true;
    return v.relations?.some((x) => x.id === r.id) ? v : { ...v, relations: [...(v.relations ?? []), r] };
  });
  return { ...b, elements };
}

/**
 * Draws a stored version's contents. A workflow whose start was since moved
 * outside is still on the board, so the board's copy wins. An arrow whose
 * other end is inside a version now stored waits with that version.
 */
function putBack(b: Board, version: ComponentVersion): Board {
  const elements = [...b.elements, ...(version.elements ?? [])];
  const ids = new Set(elements.map((e) => e.id));
  const drawable = (r: BoardRelation) => ids.has(r.from) && ids.has(r.to);
  const arrows = version.relations ?? [];
  const running = new Set((b.workflows ?? []).map((w) => w.id));
  let next = compact<Board>({
    ...b,
    elements,
    relations: [...b.relations, ...arrows.filter(drawable)],
    workflows: nonEmpty([...(b.workflows ?? []), ...(version.workflows ?? []).filter((w) => !running.has(w.id))]),
  });
  for (const r of arrows) {
    if (drawable(r)) continue;
    const [missing, other] = ids.has(r.from) ? [r.to, r.from] : [r.from, r.to];
    next = keepWith(next, r, missing, other);
  }
  return next;
}

/**
 * Stores the drawn version and draws a copy of it, "version N". The copy is
 * the board as it stands, so nothing on screen moves.
 */
export function newVersion(b: Board, id: string): Board {
  const e = find(b, id);
  const names = versionNames(e);
  must(names.length < MAX_VERSIONS, `a component can have at most ${MAX_VERSIONS} versions`);
  let n = names.length + 1;
  while (names.includes(`version ${n}`)) n++;
  const name = `version ${n}`;
  const { version } = takeOut(b, e);
  const versions = [...listed(e).map((v) => (v.name === version.name ? version : v)), { name }];
  const next = replace(b, { ...e, versionName: name, versions });
  checkTotals(next);
  return next;
}

/** A board over one of these limits could no longer be exported. */
export function checkTotals(b: Board) {
  const { relations, workflows } = everyLink(b);
  const totals: [string, number, number][] = [
    ['elements', everyElement(b.elements).length, MAX_ELEMENTS],
    ['connections', relations.length, MAX_RELATIONS],
    ['workflows', workflows.length, MAX_WORKFLOWS],
  ];
  for (const [what, have, max] of totals) must(have <= max, `that would be over ${max} ${what}, counting every version`);
}

/** Draws a stored version in place of the one drawn, which is stored instead. */
export function switchVersion(b: Board, id: string, name: string): Board {
  const e = find(b, id);
  const target = e.versions?.find((v) => v.name === name);
  must(target?.component, `${e.name} has no stored version called ${name}`);
  const { rest, version } = takeOut(b, e);
  const drawn = compact<BoardElement>({
    ...withDetails(e, target.component),
    versionName: name === FIRST_VERSION ? undefined : name,
    versions: listed(e).map((v) => (v.name === version.name ? version : v.name === name ? { name } : v)),
  });
  return putBack(replace(rest, drawn), target);
}

export function renameVersion(b: Board, id: string, name: string): Board {
  const e = find(b, id);
  const current = versionName(e);
  const next = name.trim();
  must(next, 'a version needs a name');
  // In characters, as Go counts them, not UTF-16 units.
  must([...next].length <= MAX_FIELD, 'that version name is too long');
  must(next === current || !versionNames(e).includes(next), `${e.name} already has a version called ${next}`);
  return replace(b, compact<BoardElement>({
    ...e,
    versionName: next === FIRST_VERSION ? undefined : next,
    versions: e.versions?.map((v) => (v.name === current ? { ...v, name: next } : v)),
  }));
}

/** Drops the drawn version and draws the one made before it (after, for the oldest). */
export function deleteVersion(b: Board, id: string): Board {
  const e = find(b, id);
  const all = listed(e);
  must(all.length > 1, `${e.name} has only one version`);
  const gone = versionName(e);
  const i = all.findIndex((v) => v.name === gone);
  const switched = switchVersion(b, id, (all[i - 1] ?? all[i + 1]).name);
  const drawn = find(switched, id);
  const left = listed(drawn).filter((v) => v.name !== gone);
  return pruneStored(replace(switched, compact<BoardElement>({ ...drawn, versions: left.length > 1 ? left : undefined })));
}

/** Every box on the board, drawn and stored, at any depth. */
export function everyElement(elements: readonly BoardElement[]): BoardElement[] {
  return elements.flatMap((e) => [e, ...(e.versions ?? []).flatMap((v) => everyElement(v.elements ?? []))]);
}

/** Once a box is gone for good, no stored version may point at it. */
export function pruneStored(b: Board): Board {
  const ids = new Set(everyElement(b.elements).map((e) => e.id));
  const elements = mapStored(b.elements, (v) => {
    const relations = v.relations?.filter((r) => ids.has(r.from) && ids.has(r.to));
    const workflows = v.workflows?.filter((w) => ids.has(w.entry));
    if (relations?.length === v.relations?.length && workflows?.length === v.workflows?.length) return v;
    return compact({ ...v, relations: nonEmpty(relations ?? []), workflows: nonEmpty(workflows ?? []) });
  });
  return elements === b.elements ? b : { ...b, elements };
}

/** Each box as drawn and as each stored version draws it, for what the catalog uses. */
export function catalogUses(elements: readonly BoardElement[]): { id: string; catalogId?: string; name: string }[] {
  return everyElement(elements).flatMap((e) => [
    e,
    ...(e.versions ?? []).flatMap((v) => (v.component ? [{ id: e.id, catalogId: v.component.catalogId, name: v.component.name }] : [])),
  ]);
}

/** How many boxes are placed from catalogId in any version; a box counts once. */
export function boxesUsing(elements: readonly BoardElement[], catalogId: string): number {
  return new Set(catalogUses(elements).filter((u) => u.catalogId === catalogId).map((u) => u.id)).size;
}

/** Every relation and workflow, drawn and stored. */
function everyLink(b: Board) {
  const stored = everyElement(b.elements).flatMap((e) => e.versions ?? []);
  return {
    stored,
    relations: [...b.relations, ...stored.flatMap((v) => v.relations ?? [])],
    workflows: [...(b.workflows ?? []), ...stored.flatMap((v) => v.workflows ?? [])],
  };
}

/** Every list of transforms, drawn and stored, with what it is on. */
export function everyTransforms(b: Board): { on: Scope; transforms: Transform[] }[] {
  const { relations, workflows } = everyLink(b);
  const elements = everyElement(b.elements);
  const lists: { on: Scope; transforms: Transform[] | undefined }[] = [
    { on: { kind: 'board' }, transforms: b.transforms },
    ...elements.map((e) => ({ on: { kind: 'element', id: e.id } as const, transforms: e.transforms })),
    ...elements.flatMap((e) =>
      (e.versions ?? []).map((v) => ({ on: { kind: 'element', id: e.id } as const, transforms: v.component?.transforms }))),
    ...relations.map((r) => ({ on: { kind: 'relation', id: r.id } as const, transforms: r.transforms })),
    ...workflows.map((w) => ({ on: { kind: 'workflow', id: w.id } as const, transforms: w.transforms })),
  ];
  return lists.flatMap((l) => (l.transforms ? [{ on: l.on, transforms: l.transforms }] : []));
}

/** Every id on the board, drawn and stored, so a new one collides with none. */
export function takenIds(b: Board) {
  const { relations, workflows } = everyLink(b);
  const ids = (list: readonly { id: string }[]) => new Set(list.map((x) => x.id));
  return {
    elements: ids(everyElement(b.elements)),
    relations: ids(relations),
    workflows: ids(workflows),
    transforms: ids(everyTransforms(b).flatMap((l) => l.transforms)),
  };
}
