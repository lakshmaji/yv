// A board's SQL (folders' is in folders.ts). Everything above deals in Board
// objects.
//
// Edits are applied in memory by the pure reducer in model/edits.ts; the repo
// persists the result with saveBoard, which replaces the board's rows in one
// transaction. One implementation of every edit, not a reducer plus a SQL
// twin that can disagree — and undo is just saving an earlier Board.
import type { PGliteInterface, Transaction } from '@electric-sql/pglite';
import type { ArrowHead, Board, BoardElement, BoardLayout, BoardRelation, BoardRoute, ComponentVersion, Corners, EdgeColors, EdgeStyle, NodeStyle, Packet, StrokeStyle, StrokeWidth, Transform, Workflow } from '../../types';
import type { RanVersion } from '../replay/ran';
import type { Trace } from '../sim/trace';
import { cleanName, sanitizeDoc, type Design } from '../design/doc';
import { boxesUsing, takenIds } from '../model/versions';

type Tx = PGliteInterface | Transaction;

export interface BoardSummary {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  elementCount: number;
  /** The folder it is filed in; null at home. */
  folderId: string | null;
}

export interface RunSummary {
  id: string;
  workflowId: string;
  createdAt: string;
  seed: number | null;
  frames: number;
  /** The component versions it went through, for the runs that recorded any. */
  ran: RanVersion[];
}

export async function listBoards(db: Tx): Promise<BoardSummary[]> {
  const { rows } = await db.query<{
    id: string; name: string; description: string; updated_at: Date; n: number; folder_id: string | null;
  }>(`
    SELECT b.id, b.name, b.description, b.updated_at, b.folder_id,
           (SELECT count(*)::int FROM elements e WHERE e.board_id = b.id) AS n
    FROM boards b ORDER BY b.updated_at DESC, b.name`);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    updatedAt: new Date(r.updated_at).toISOString(),
    elementCount: r.n,
    folderId: r.folder_id,
  }));
}

export async function boardExists(db: Tx, id: string): Promise<boolean> {
  const { rows } = await db.query(`SELECT 1 FROM boards WHERE id = $1`, [id]);
  return rows.length > 0;
}

export async function deleteBoard(db: Tx, id: string): Promise<void> {
  await db.query(`DELETE FROM boards WHERE id = $1`, [id]);
}

/** Inserts a board that must not exist yet, filed in folderId. */
export async function insertBoard(db: PGliteInterface, board: Board, folderId: string | null = null): Promise<void> {
  await db.transaction((tx) => writeBoard(tx, board, folderId));
}

/** insertBoard inside a transaction of the caller's. */
export async function writeBoard(tx: Transaction, board: Board, folderId: string | null): Promise<void> {
  await tx.query(
    `INSERT INTO boards (id, name, description, node_style, layout, edge_style, edge_colors, fill_components, folder_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [...boardRow(board), folderId],
  );
  await writeContents(tx, board);
}

/** Renames a stored board without touching its contents. False when it does not exist. */
export async function renameBoard(db: Tx, id: string, name: string): Promise<boolean> {
  const { affectedRows } = await db.query(`UPDATE boards SET name = $2 WHERE id = $1`, [id, name]);
  return (affectedRows ?? 0) > 0;
}

/** Replaces a stored board with this one, creating it if missing. */
export async function saveBoard(db: PGliteInterface, board: Board): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO boards (id, name, description, node_style, layout, edge_style, edge_colors, fill_components) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description,
         node_style = EXCLUDED.node_style, layout = EXCLUDED.layout, edge_style = EXCLUDED.edge_style,
         edge_colors = EXCLUDED.edge_colors, fill_components = EXCLUDED.fill_components, updated_at = now()`,
      boardRow(board),
    );
    // Saving an edit must not erase history: only the runs of workflows that
    // no version holds any more go.
    await tx.query(`DELETE FROM runs WHERE board_id = $1 AND NOT (workflow_id = ANY($2::text[]))`, [
      board.id, [...takenIds(board).workflows],
    ]);
    await tx.query(`DELETE FROM transforms WHERE board_id = $1`, [board.id]);
    await tx.query(`DELETE FROM workflows WHERE board_id = $1`, [board.id]);
    await tx.query(`DELETE FROM relations WHERE board_id = $1`, [board.id]);
    await tx.query(`DELETE FROM elements WHERE board_id = $1`, [board.id]);
    await writeContents(tx, board);
  });
}

/** The boards row; defaults are stored as their names so the CHECKs hold. */
function boardRow(board: Board) {
  return [
    board.id, board.name, board.description ?? '', board.nodeStyle ?? 'card',
    board.layout ?? 'grid', board.edgeStyle ?? 'straight', board.edgeColors ?? 'protocol', board.fillComponents ?? null,
  ];
}

/** Parents before children, so the self-referencing FK is satisfied row by row. */
export function parentFirst(elements: BoardElement[]): BoardElement[] {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const out: BoardElement[] = [];
  const done = new Set<string>();
  const visit = (e: BoardElement, seen: Set<string>) => {
    if (done.has(e.id)) return;
    if (seen.has(e.id)) throw new Error(`element ${e.id}: parent chain is a cycle`);
    seen.add(e.id);
    const p = e.parentId ? byId.get(e.parentId) : undefined;
    if (p) visit(p, seen);
    done.add(e.id);
    out.push(e);
  };
  for (const e of elements) visit(e, new Set());
  return out;
}

async function writeContents(tx: Transaction, board: Board): Promise<void> {
  const order = new Map(board.elements.map((e, i) => [e.id, i]));
  for (const e of parentFirst(board.elements)) {
    await tx.query(
      `INSERT INTO elements (board_id, id, parent_id, level, catalog_id, name, description, technology, props, x, y, w, h, be_x, be_y, fill, stroke, ord,
         version_name, versions, corners)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        board.id, e.id, e.parentId || null, e.level, e.catalogId || null, e.name,
        e.description || null, e.technology || null, e.props ? JSON.stringify(e.props) : null,
        e.x ?? null, e.y ?? null, e.w ?? null, e.h ?? null,
        e.birdsEye?.x ?? null, e.birdsEye?.y ?? null, e.fill || null, e.stroke || null, order.get(e.id),
        e.versionName || null, e.versions ? JSON.stringify(e.versions) : null, e.corners || null,
      ],
    );
  }
  for (const [i, r] of board.relations.entries()) {
    await tx.query(
      `INSERT INTO relations (board_id, id, from_id, to_id, protocol, mode, label, grp, color, route,
         stroke_width, stroke_style, edge_style, start_head, end_head, ord)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [board.id, r.id, r.from, r.to, r.protocol || null, r.mode || null, r.label || null, r.group || null, r.color || null,
        r.route ? JSON.stringify(r.route) : null,
        r.strokeWidth || null, r.strokeStyle || null, r.edgeStyle || null, r.startHead || null, r.endHead || null, i],
    );
  }
  for (const [i, w] of (board.workflows ?? []).entries()) {
    await tx.query(
      `INSERT INTO workflows (board_id, id, name, entry_id, request, seed, ord) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [board.id, w.id, w.name, w.entry, JSON.stringify(w.request ?? {}), w.seed ?? null, i],
    );
  }
  const scopes: [kind: string, col: string | null, owner: string | null, ts: Transform[] | undefined][] = [
    ['board', null, null, board.transforms],
    ...board.elements.map((e) => ['element', 'element_id', e.id, e.transforms] as const),
    ...board.relations.map((r) => ['relation', 'relation_id', r.id, r.transforms] as const),
    ...(board.workflows ?? []).map((w) => ['workflow', 'workflow_id', w.id, w.transforms] as const),
  ].map((s) => [...s] as [string, string | null, string | null, Transform[] | undefined]);
  for (const [kind, col, owner, ts] of scopes) {
    for (const [pos, t] of (ts ?? []).entries()) {
      await tx.query(
        `INSERT INTO transforms (board_id, id, scope_kind, element_id, relation_id, workflow_id, position, name, disabled, when_expr, ops, script)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          board.id, t.id, kind,
          col === 'element_id' ? owner : null,
          col === 'relation_id' ? owner : null,
          col === 'workflow_id' ? owner : null,
          pos, t.name || null, !!t.disabled, t.when || null,
          t.ops?.length ? JSON.stringify(t.ops) : null, t.script || null,
        ],
      );
    }
  }
}

interface ElementRow {
  id: string; parent_id: string | null; level: BoardElement['level']; catalog_id: string | null;
  name: string; description: string | null; technology: string | null; props: Record<string, unknown> | null;
  x: number | null; y: number | null; w: number | null; h: number | null;
  be_x: number | null; be_y: number | null; fill: string | null; stroke: string | null; corners: Corners | null;
  version_name: string | null; versions: ComponentVersion[] | null;
}
interface RelationRow {
  id: string; from_id: string; to_id: string; protocol: string | null; mode: '' | 'async' | null; label: string | null;
  grp: string | null;
  color: string | null;
  route: BoardRoute | null;
  stroke_width: StrokeWidth | null; stroke_style: StrokeStyle | null; edge_style: EdgeStyle | null;
  start_head: ArrowHead | null; end_head: ArrowHead | null;
}
interface WorkflowRow { id: string; name: string; entry_id: string; request: Packet; seed: string | number | null }
interface TransformRow {
  id: string; scope_kind: string; element_id: string | null; relation_id: string | null; workflow_id: string | null;
  name: string | null; disabled: boolean; when_expr: string | null; ops: Transform['ops'] | null; script: string | null;
}

/** Drops undefined keys so a loaded board equals the one that was saved. */
function compact<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

function toElement(e: ElementRow, transforms?: Transform[]): BoardElement {
  return compact<BoardElement>({
    id: e.id,
    parentId: e.parent_id ?? undefined,
    level: e.level,
    catalogId: e.catalog_id ?? undefined,
    name: e.name,
    description: e.description ?? undefined,
    technology: e.technology ?? undefined,
    props: e.props ?? undefined,
    x: e.x ?? undefined,
    y: e.y ?? undefined,
    w: e.w ?? undefined,
    h: e.h ?? undefined,
    birdsEye: e.be_x != null && e.be_y != null ? { x: e.be_x, y: e.be_y } : undefined,
    fill: e.fill ?? undefined,
    stroke: e.stroke ?? undefined,
    corners: e.corners ?? undefined,
    versionName: e.version_name ?? undefined,
    versions: e.versions ?? undefined,
    transforms,
  });
}

export async function loadBoard(db: Tx, id: string): Promise<Board | null> {
  const { rows: boards } = await db.query<{
    id: string; name: string; description: string; node_style: NodeStyle;
    layout: BoardLayout; edge_style: EdgeStyle; edge_colors: EdgeColors; fill_components: boolean | null;
  }>(
    `SELECT id, name, description, node_style, layout, edge_style, edge_colors, fill_components FROM boards WHERE id = $1`, [id],
  );
  if (!boards.length) return null;
  const [els, rels, wfs, tfs] = await Promise.all([
    db.query<ElementRow>(`SELECT * FROM elements WHERE board_id = $1 ORDER BY ord`, [id]),
    db.query<RelationRow>(`SELECT * FROM relations WHERE board_id = $1 ORDER BY ord`, [id]),
    db.query<WorkflowRow>(`SELECT * FROM workflows WHERE board_id = $1 ORDER BY ord`, [id]),
    db.query<TransformRow>(`SELECT * FROM transforms WHERE board_id = $1 ORDER BY position`, [id]),
  ]);

  const byScope = new Map<string, Transform[]>();
  for (const t of tfs.rows) {
    const key = `${t.scope_kind}:${t.element_id ?? t.relation_id ?? t.workflow_id ?? ''}`;
    const list = byScope.get(key) ?? [];
    list.push(compact<Transform>({
      id: t.id,
      name: t.name ?? undefined,
      disabled: t.disabled || undefined,
      when: t.when_expr ?? undefined,
      ops: t.ops ?? undefined,
      script: t.script ?? undefined,
    }));
    byScope.set(key, list);
  }
  const scoped = (key: string) => byScope.get(key);

  const b = boards[0];
  return compact<Board>({
    id: b.id,
    name: b.name,
    description: b.description || undefined,
    version: 1,
    // 'card' is the default and is left out, so a board that never chose
    // round-trips without gaining a field.
    nodeStyle: b.node_style === 'card' ? undefined : b.node_style,
    layout: b.layout === 'grid' ? undefined : b.layout,
    edgeStyle: b.edge_style === 'straight' ? undefined : b.edge_style,
    edgeColors: b.edge_colors === 'protocol' ? undefined : b.edge_colors,
    fillComponents: b.fill_components ?? undefined,
    elements: els.rows.map((e) => toElement(e, scoped(`element:${e.id}`))),
    relations: rels.rows.map((r) => compact<BoardRelation>({
      id: r.id,
      from: r.from_id,
      to: r.to_id,
      protocol: r.protocol ?? undefined,
      mode: r.mode || undefined,
      label: r.label ?? undefined,
      group: r.grp ?? undefined,
      color: r.color ?? undefined,
      strokeWidth: r.stroke_width ?? undefined,
      strokeStyle: r.stroke_style ?? undefined,
      edgeStyle: r.edge_style ?? undefined,
      startHead: r.start_head ?? undefined,
      endHead: r.end_head ?? undefined,
      route: r.route ?? undefined,
      transforms: scoped(`relation:${r.id}`),
    })),
    transforms: scoped('board:'),
    workflows: wfs.rows.length
      ? wfs.rows.map((w) => compact<Workflow>({
          id: w.id,
          name: w.name,
          entry: w.entry_id,
          request: w.request,
          seed: w.seed == null ? undefined : Number(w.seed),
          transforms: scoped(`workflow:${w.id}`),
        }))
      : undefined,
  });
}

/**
 * Ancestors of an element, nearest first, by recursive CTE. The in-memory
 * index in model/hierarchy.ts answers this for rendering; this is for
 * callers that hold only the database.
 */
export async function ancestorIds(db: Tx, boardId: string, elementId: string): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `WITH RECURSIVE up(id, parent_id, depth) AS (
       SELECT id, parent_id, 0 FROM elements WHERE board_id = $1 AND id = $2
       UNION ALL
       SELECT e.id, e.parent_id, up.depth + 1
       FROM elements e JOIN up ON e.board_id = $1 AND e.id = up.parent_id
       WHERE up.depth < 64
     )
     SELECT id FROM up WHERE depth > 0 ORDER BY depth`,
    [boardId, elementId],
  );
  return rows.map((r) => r.id);
}

/**
 * Boards with boxes placed from a catalog entry, and how many each has. A box
 * counts if any of its versions uses the entry: switching to it would need it.
 */
export async function catalogUsage(db: Tx, catalogId: string): Promise<{ boardId: string; name: string; count: number }[]> {
  const { rows } = await db.query<ElementRow & { board_id: string; board_name: string }>(
    `SELECT e.*, b.name AS board_name
     FROM elements e JOIN boards b ON b.id = e.board_id
     WHERE e.catalog_id = $1 OR e.versions IS NOT NULL
     ORDER BY b.name, e.board_id`,
    [catalogId],
  );
  const boards = new Map<string, { name: string; elements: BoardElement[] }>();
  for (const r of rows) {
    const board = boards.get(r.board_id) ?? { name: r.board_name, elements: [] };
    board.elements.push(toElement(r));
    boards.set(r.board_id, board);
  }
  return [...boards]
    .map(([boardId, b]) => ({ boardId, name: b.name, count: boxesUsing(b.elements, catalogId) }))
    .filter((u) => u.count > 0);
}

// ── Runs ───────────────────────────────────────────────────────────────

export async function saveRun(db: Tx, boardId: string, run: { id: string; workflowId: string; seed?: number; trace: Trace; ran?: RanVersion[] }) {
  // Kept in the trace's JSON: a new column would be a migration, and an older
  // build sets aside a whole snapshot it cannot open.
  await db.query(
    `INSERT INTO runs (board_id, id, workflow_id, seed, trace) VALUES ($1,$2,$3,$4,$5)`,
    [boardId, run.id, run.workflowId, run.seed ?? null, JSON.stringify({ ...run.trace, ran: run.ran })],
  );
}

export async function listRuns(db: Tx, boardId: string, workflowId: string): Promise<RunSummary[]> {
  const { rows } = await db.query<{ id: string; workflow_id: string; created_at: Date; seed: string | number | null; frames: number; ran: RanVersion[] | null }>(
    `SELECT id, workflow_id, created_at, seed, jsonb_array_length(trace->'frames') AS frames, trace->'ran' AS ran
     FROM runs WHERE board_id = $1 AND workflow_id = $2 ORDER BY created_at DESC, id DESC`,
    [boardId, workflowId],
  );
  return rows.map((r) => ({
    id: r.id,
    workflowId: r.workflow_id,
    createdAt: new Date(r.created_at).toISOString(),
    seed: r.seed == null ? null : Number(r.seed),
    frames: r.frames,
    ran: r.ran ?? [],
  }));
}

export async function loadRun(db: Tx, boardId: string, runId: string): Promise<Trace | null> {
  const { rows } = await db.query<{ trace: Trace }>(`SELECT trace - 'ran' AS trace FROM runs WHERE board_id = $1 AND id = $2`, [boardId, runId]);
  return rows[0]?.trace ?? null;
}

export async function deleteRun(db: Tx, boardId: string, runId: string) {
  await db.query(`DELETE FROM runs WHERE board_id = $1 AND id = $2`, [boardId, runId]);
}

// ── Designs ────────────────────────────────────────────────────────────

type DesignRow = { id: string; name: string; doc: unknown; updated_at: Date };
const toDesign = (r: DesignRow): Design => ({
  id: r.id,
  name: r.name,
  // Read back from a snapshot file: sanitised, never trusted.
  doc: sanitizeDoc(r.doc),
  updatedAt: new Date(r.updated_at).toISOString(),
});

/** Every design, most recently changed first. */
export async function listDesigns(db: Tx): Promise<Design[]> {
  const { rows } = await db.query<DesignRow>(`SELECT id, name, doc, updated_at FROM designs ORDER BY updated_at DESC, name, id`);
  return rows.map(toDesign);
}

export async function loadDesign(db: Tx, id: string): Promise<Design | null> {
  const { rows } = await db.query<DesignRow>(`SELECT id, name, doc, updated_at FROM designs WHERE id = $1`, [id]);
  return rows[0] ? toDesign(rows[0]) : null;
}

/** Creates or replaces a design; the stored copy is sanitised like a loaded one. */
export async function saveDesign(db: Tx, d: Pick<Design, 'id' | 'name' | 'doc'>): Promise<void> {
  await db.query(
    `INSERT INTO designs (id, name, doc) VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, doc = EXCLUDED.doc, updated_at = now()`,
    [d.id, cleanName(d.name), JSON.stringify(sanitizeDoc(d.doc))],
  );
}

export async function renameDesign(db: Tx, id: string, name: string): Promise<boolean> {
  const { affectedRows } = await db.query(`UPDATE designs SET name = $2, updated_at = now() WHERE id = $1`, [id, cleanName(name)]);
  return (affectedRows ?? 0) > 0;
}

export async function deleteDesign(db: Tx, id: string): Promise<void> {
  await db.query(`DELETE FROM designs WHERE id = $1`, [id]);
}
