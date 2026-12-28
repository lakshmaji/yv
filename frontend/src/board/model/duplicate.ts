// A second copy of a box: what is inside it and the connections among them,
// under new ids. Its versions, the workflows that start in it and the
// connections out of it stay with the original. Pure.
import type { Board, BoardElement, BoardRelation, Transform, TransformOp } from '../../types';
import { must } from './editError';
import { buildHierarchy, childrenOf, parentOf, subtreeIds } from './hierarchy';
import { newId } from './ids';
import { copyName } from './names';
import { takenIds } from './versions';

export interface BoxCopy {
  /** The copy of the box itself; the rest are what is inside it. */
  id: string;
  elements: BoardElement[];
  relations: BoardRelation[];
}

/** What to add for a copy of box `id` whose own position is `at`. */
export function copyBox(b: Board, id: string, at: { x: number; y: number }, makeId: typeof newId = newId): BoxCopy {
  const h = buildHierarchy(b.elements);
  must(h.byId.has(id), `no ${id} on this board`);
  const taken = takenIds(b);
  const claim = (prefix: string, ids: Set<string>) => {
    const next = makeId(prefix, ids);
    ids.add(next);
    return next;
  };
  const fresh = (list: Transform[]) =>
    list.map((t) => ({ ...structuredClone(t), id: claim(t.name || 'transform', taken.transforms) }));

  const inside = subtreeIds(h, id);
  const sources = b.elements.filter((e) => inside.has(e.id));
  const ids = new Map(sources.map((e) => [e.id, claim(e.name, taken.elements)]));
  const siblings = new Set(childrenOf(h, parentOf(h, id)).map((e) => e.name));

  const elements = sources.map((e) => {
    const { versions: _v, versionName: _n, ...box } = structuredClone(e);
    const copy: BoardElement = { ...box, id: ids.get(e.id)! };
    if (e.transforms) copy.transforms = fresh(e.transforms);
    if (e.id !== id) {
      copy.parentId = ids.get(e.parentId!)!;
      return copy;
    }
    // The box itself goes beside the original; what is inside keeps its place.
    delete copy.birdsEye;
    return { ...copy, name: copyName(e.name, siblings), x: at.x, y: at.y };
  });

  const wires = b.relations.filter((r) => inside.has(r.from) && inside.has(r.to));
  const relations = wires.map((r) => {
    const from = ids.get(r.from)!;
    const to = ids.get(r.to)!;
    const copy: BoardRelation = { ...structuredClone(r), id: claim(`${from}-${to}`, taken.relations), from, to };
    if (r.transforms) copy.transforms = fresh(r.transforms);
    return copy;
  });

  // A route names what it sends to. An element's id wins, as it does there.
  const renamed = new Map([...relations.map((r, i): [string, string] => [wires[i].id, r.id]), ...ids]);
  for (const t of [...elements, ...relations].flatMap((x) => x.transforms ?? [])) reroute(t.ops ?? [], renamed);

  return { id: ids.get(id)!, elements, relations };
}

/** Points the route ops of a copy at the copy's own boxes and connections. */
function reroute(ops: TransformOp[], renamed: Map<string, string>): void {
  const own = (name: unknown) => renamed.get(String(name)) ?? String(name);
  for (const { op, args } of ops) {
    if (op !== 'route' || !args) continue;
    // `to` is a list, or text with commas in it, as the op reads it.
    if (Array.isArray(args.to)) args.to = args.to.map(own);
    else if (typeof args.to === 'string') args.to = args.to.split(',').map((s) => own(s.trim())).join(', ');
    if (args.weights && typeof args.weights === 'object') {
      args.weights = Object.fromEntries(Object.entries(args.weights).map(([name, weight]) => [own(name), weight]));
    }
  }
}
