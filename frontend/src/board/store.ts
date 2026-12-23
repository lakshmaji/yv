// State and actions for yv board. Kept apart from the command runner's
// store.ts: the two share nothing but the window.
//
// Data flow: an edit goes through the pure reducer (model/edits.ts) into a
// History; the present Board is written to PGlite (db/repo.ts) shortly after,
// and the persister snapshots PGlite to disk through Go after that. A
// workflow run goes to the simulation worker and comes back as a Trace the
// time machine indexes.
import type { PGliteInterface } from '@electric-sql/pglite';
import { batch, createMemo, createRoot, createSignal } from 'solid-js';
import type { Board, BoardImportResult, CustomComponent, IconPick } from '../types';
import { CUSTOM_PREFIX, customComponents, setCustomComponents, setDesignIcons } from './catalog/custom';
import { cleanName, emptyDoc, type Design } from './design/doc';
import { designDataUrl } from './design/svg';
import type { Persister } from './db/persist';
import * as repo from './db/repo';
import { commit, EditError, redo, startHistory, undo, type EditOp, type History } from './model/edits';
import { buildHierarchy, parentOf, type FocusId } from './model/hierarchy';
import { getEntry, instantiate } from './catalog/registry';
import type { Point } from './render/geometry';
import { newId } from './model/ids';
import type { Scope } from './model/scope';
import { autoArrangeOps } from './autoArrange';
import { createOpenBoxes } from './openBoxes';
import { contentOrigin } from './render/expand';
import { anchorBirdsEye, contentPoint } from './render/anchor';
import type { Drop } from './render/drop';
import { arrangeLevel } from './render/nested';
import { focusShowing } from './render/scene';
import { sampleBoard, type SampleId } from './sample';
import type { SimRunner } from './sim/host';
import type { Trace } from './sim/trace';
import { inFlight } from './replay/inflight';
import { initialTimeline, timelineReducer, type TimelineAction } from './replay/timeline';

export interface BoardBridge {
  ImportBoard(): Promise<BoardImportResult>;
  ExportBoard(board: Board): Promise<string>;
}

/** Go's store of the user's own components; see internal/board/components.go. */
export interface ComponentBridge {
  ListBoardComponents(): Promise<CustomComponent[]>;
  SaveBoardComponent(c: CustomComponent): Promise<string>;
  DeleteBoardComponent(id: string): Promise<string>;
  PickBoardComponentIcon(): Promise<IconPick>;
}

export interface BoardStoreDeps {
  db: PGliteInterface;
  persister: Persister;
  sim: SimRunner;
  bridge: BoardBridge;
  /** Absent in tests that do not need it: the palette then offers no editor. */
  components?: ComponentBridge;
  /** Delay before an edit is written to PGlite. */
  saveDelayMs?: number;
  /** Delay before an edit re-runs the loaded workflow. */
  rerunDelayMs?: number;
}

export interface Notice {
  kind: 'error' | 'info';
  text: string;
  details?: string[];
}

export type Mode = 'view' | 'edit';
/** What a press on a box does in Edit mode: pick it up, or draw a line (an arrow) from it. */
export type Tool = 'select' | 'line';

/** One level at a time, or every level at once as nested frames (rearrange only). */
export type View = 'levels' | 'birdseye';

export type { Drop } from './render/drop';

export type BoardStore = ReturnType<typeof createBoardStore>;

export function createBoardStore(deps: BoardStoreDeps) {
  return createRoot((dispose) => {
    const { db, persister, sim, bridge } = deps;
    const saveDelay = deps.saveDelayMs ?? 300;

    const [boards, setBoards] = createSignal<repo.BoardSummary[]>([]);
    const [history, setHistory] = createSignal<History | null>(null);
    const [focus, setFocus] = createSignal<FocusId>(null);
    const [selection, setSelection] = createSignal<Scope | null>(null);
    const [mode, setModeSig] = createSignal<Mode>('view');
    const [tool, setToolSig] = createSignal<Tool>('select');
    // Leaving Edit mode puts the line tool down: View mode draws nothing.
    const setMode = (m: Mode) => {
      batch(() => {
        setModeSig(m);
        if (m === 'view') setToolSig('select');
      });
    };
    // Picking up the line tool is editing, so it switches to Edit mode.
    const setTool = (t: Tool) => {
      batch(() => {
        if (t === 'line') setModeSig('edit');
        setToolSig(t);
      });
    };
    const [view, setView] = createSignal<View>('levels');
    const openBoxes = createOpenBoxes();
    const [notice, setNotice] = createSignal<Notice | null>(null);

    const [trace, setTrace] = createSignal<Trace | null>(null);
    const [timeline, setTimeline] = createSignal(initialTimeline());
    const [activeWorkflow, setActiveWorkflow] = createSignal<string | null>(null);
    const [runs, setRuns] = createSignal<repo.RunSummary[]>([]);
    const [running, setRunning] = createSignal(false);
    const [follow, setFollow] = createSignal(false);
    const [autoRerun, setAutoRerun] = createSignal(true);

    const board = () => history()?.present ?? null;
    const hierarchy = createMemo(() => buildHierarchy(board()?.elements ?? []));
    const frame = () => trace()?.frames[timeline().cursor] ?? null;
    // Other lanes mid-flight at the cursor, so a fan-out replays in parallel.
    const lanesInFlight = createMemo(() => inFlight(trace()?.frames ?? [], timeline().cursor));
    const canUndo = () => (history()?.past.length ?? 0) > 0;
    const canRedo = () => (history()?.future.length ?? 0) > 0;

    const fail = (e: unknown, prefix = ''): undefined => {
      setNotice({ kind: 'error', text: prefix + (e instanceof Error ? e.message : String(e)) });
      return undefined;
    };

    // ── persistence ─────────────────────────────────────────────────────

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    let saving: Promise<void> | null = null;

    const writeNow = async () => {
      saveTimer = null;
      const b = board();
      if (!b) return;
      try {
        await repo.saveBoard(db, b);
        persister.schedule();
      } catch (e) {
        fail(e, 'could not save the board: ');
      }
    };

    const saveSoon = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saving = writeNow().finally(() => (saving = null));
      }, saveDelay);
    };

    /** Writes everything pending to PGlite and the snapshot to disk. */
    const flush = async () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        await writeNow();
      }
      if (saving) await saving;
      await persister.flush();
    };

    // ── boards ──────────────────────────────────────────────────────────

    const [designs, setDesigns] = createSignal<Design[]>([]);

    const refresh = async () => {
      setBoards(await repo.listBoards(db));
      await loadDesigns();
    };

    const resetView = () =>
      batch(() => {
        setFocus(null);
        setSelection(null);
        openBoxes.clear();
        setTrace(null);
        setTimeline(initialTimeline());
        setActiveWorkflow(null);
        setRuns([]);
      });

    const open = async (id: string) => {
      await flush();
      const b = await repo.loadBoard(db, id);
      if (!b) return fail(`board ${id} no longer exists`);
      batch(() => {
        setHistory(startHistory(b));
        resetView();
      });
      // A board with workflows opens ready to run its first one.
      const first = b.workflows?.[0];
      if (first) await selectWorkflow(first.id);
    };

    const close = async () => {
      await flush();
      batch(() => {
        setHistory(null);
        resetView();
      });
    };

    const takenBoardIds = async () => new Set((await repo.listBoards(db)).map((b) => b.id));

    /** Inserts a board under a fresh id if its own is taken: an import never overwrites. */
    const insertFresh = async (b: Board) => {
      const taken = await takenBoardIds();
      const fresh = taken.has(b.id) ? { ...b, id: newId(b.id, taken), name: `${b.name} (copy)` } : b;
      await repo.insertBoard(db, fresh);
      persister.schedule();
      await refresh();
      await open(fresh.id);
      return fresh;
    };

    const create = async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return fail('a board needs a name');
      const taken = await takenBoardIds();
      return insertFresh({ id: newId(trimmed, taken), name: trimmed, version: 1, elements: [], relations: [] });
    };

    const createSample = (id: SampleId = 'aws') => insertFresh(sampleBoard(id));

    /**
     * Renames any board in the list. The open one goes through the edit
     * pipeline, so the rename can be undone and is saved with its contents;
     * any other is renamed in place without being opened.
     */
    const rename = async (id: string, name: string) => {
      const next = name.trim();
      if (!next) return fail('a board needs a name');
      if (board()?.id === id) {
        if (next !== board()!.name) edit({ type: 'renameBoard', name: next });
        await flush();
      } else {
        if (!(await repo.renameBoard(db, id, next))) return fail(`board ${id} no longer exists`);
        persister.schedule();
      }
      await refresh();
    };

    const remove = async (id: string) => {
      if (board()?.id === id) await close();
      await repo.deleteBoard(db, id);
      persister.schedule();
      await refresh();
    };

    const importFile = async () => {
      let res: BoardImportResult;
      try {
        res = await bridge.ImportBoard();
      } catch (e) {
        return fail(e, 'import failed: ');
      }
      if (res.errors?.length) {
        setNotice({ kind: 'error', text: `${res.path || 'the file'} is not a valid board`, details: res.errors });
        return;
      }
      if (!res.board) return; // cancelled
      const b = await insertFresh(res.board);
      setNotice({ kind: 'info', text: `imported ${b.name}` });
    };

    const exportCurrent = async () => {
      const b = board();
      if (!b) return;
      try {
        const path = await bridge.ExportBoard(b);
        if (path) setNotice({ kind: 'info', text: `exported to ${path}` });
      } catch (e) {
        fail(e, 'export failed: ');
      }
    };

    // ── editing ─────────────────────────────────────────────────────────

    /** Applies an edit. False (with a notice) when the edit is not allowed. */
    const edit = (op: EditOp, coalesceKey?: string): boolean => {
      const h = history();
      if (!h) return false;
      try {
        setHistory(commit(h, op, coalesceKey));
      } catch (e) {
        if (e instanceof EditError) {
          fail(e);
          return false;
        }
        throw e;
      }
      afterChange();
      return true;
    };

    const afterChange = () => {
      // An edit can delete what is focused or selected.
      const h = hierarchy();
      const f = focus();
      if (f !== null && !h.byId.has(f)) setFocus(null);
      const sel = selection();
      const b = board()!;
      if (
        (sel?.kind === 'element' && !h.byId.has(sel.id)) ||
        (sel?.kind === 'relation' && !b.relations.some((r) => r.id === sel.id)) ||
        (sel?.kind === 'workflow' && !(b.workflows ?? []).some((w) => w.id === sel.id))
      ) {
        setSelection(null);
      }
      saveSoon();
      if (autoRerun() && trace() && activeWorkflow()) rerunSoon();
    };

    const doUndo = () => {
      const h = history();
      if (!h || !h.past.length) return;
      setHistory(undo(h));
      afterChange();
    };

    const doRedo = () => {
      const h = history();
      if (!h || !h.future.length) return;
      setHistory(redo(h));
      afterChange();
    };

    /** Every transform id on the board, so new ones never collide. */
    const transformIds = (b: Board) =>
      new Set([
        ...(b.transforms ?? []),
        ...b.elements.flatMap((e) => e.transforms ?? []),
        ...b.relations.flatMap((r) => r.transforms ?? []),
        ...(b.workflows ?? []).flatMap((w) => w.transforms ?? []),
      ].map((t) => t.id));

    // Where click-to-add puts a component; the canvas supplies the middle of the view.
    let placementHint: () => Point = () => ({ x: 40, y: 40 });
    const setPlacementHint = (f: () => Point) => {
      placementHint = f;
    };
    // Where a component dragged from the palette lands. The canvas turns a
    // screen point into a drop, or null when the point is not over it: the new
    // card's top-left, in the levels view on the level under the pointer; in
    // bird's-eye inside the content of the frame under the pointer.
    let dropPoint: (client: { clientX: number; clientY: number }) => Drop | null = () => null;
    const setDropPoint = (f: typeof dropPoint) => {
      dropPoint = f;
    };

    /** Where a new box goes on a level it was not placed on: right of what is there. */
    const freeSpot = (b: Board, parentId: string | null): Point => {
      const level = b.elements.filter((e) => (e.parentId ?? null) === parentId);
      if (!level.length) return { x: 40, y: 40 };
      return {
        x: Math.max(...level.map((e) => (e.x ?? 0) + (e.w ?? 200))) + 60,
        y: Math.min(...level.map((e) => e.y ?? 0)),
      };
    };

    /**
     * Adds a catalog component on a level, optionally with its bird's-eye
     * position, relative to the parent frame's content. Returns its id.
     */
    const placeIn = (entryId: string, parentId: string | null, at: Point, birdsEye?: Point): string | null => {
      const b = board();
      const entry = getEntry(entryId);
      if (!b || !entry) return null;
      const el = instantiate(entry, {
        parentId: parentId ?? undefined,
        parentLevel: parentId ? hierarchy().byId.get(parentId)?.level ?? null : null,
        x: at.x,
        y: at.y,
        takenElementIds: new Set(b.elements.map((e) => e.id)),
        takenTransformIds: transformIds(b),
      });
      // The frame grows round its new child and a layered level re-centres it:
      // settle the offset so the box is drawn where `birdsEye` pointed before.
      if (birdsEye) el.birdsEye = anchorBirdsEye(b, [...b.elements, el], el.id, contentPoint(b, parentId, birdsEye), birdsEye);
      if (!edit({ type: 'addElement', element: el })) return null;
      batch(() => {
        setSelection({ kind: 'element', id: el.id });
        setMode('edit');
      });
      return el.id;
    };

    /**
     * Adds a catalog component. In the levels view it goes inside the open
     * level, at `at` or the middle of the view. Bird's-eye positions are laid
     * out, not stored, so there it goes on the top level, beside what is
     * there, and keeps `at` (or the middle of the view) as where it is drawn.
     */
    const place = (entryId: string, at?: Point): string | null => {
      const b = board();
      if (!b) return null;
      const p = at ?? placementHint();
      if (view() === 'birdseye') return placeIn(entryId, null, freeSpot(b, null), p);
      return placeIn(entryId, focus(), p);
    };

    /** Places a catalog component where it was dropped; null if not over the canvas. */
    const placeAt = (entryId: string, client: { clientX: number; clientY: number }): string | null => {
      const d = dropPoint(client);
      const b = board();
      if (!d || !b) return null;
      if (d.kind === 'level') return placeIn(entryId, d.parentId ?? focus(), d.at);
      return placeIn(entryId, d.parentId, freeSpot(b, d.parentId), d.at);
    };

    // ── the user's own components ───────────────────────────────────────

    const components = deps.components;

    const loadComponents = async () => {
      if (!components) return;
      try {
        // Go has sent null for an empty list before; treat it as none.
        setCustomComponents((await components.ListBoardComponents()) ?? []);
      } catch (e) {
        fail(e, 'could not load your components: ');
      }
    };

    /** Saves c. Every reason it was refused, or [] once saved and reloaded. */
    const saveComponent = async (c: CustomComponent): Promise<string[]> => {
      if (!components) return ['components are not available here'];
      const { iconUrl: _derived, ...stored } = c;
      const msg = await components.SaveBoardComponent(stored);
      if (msg) return msg.split('\n');
      await loadComponents();
      return [];
    };

    const deleteComponent = async (id: string): Promise<string | null> => {
      if (!components) return 'components are not available here';
      const msg = await components.DeleteBoardComponent(id);
      if (msg) return msg;
      await loadComponents();
      return null;
    };

    const pickComponentIcon = async (): Promise<IconPick> =>
      components ? components.PickBoardComponentIcon() : { error: 'components are not available here' };

    /**
     * Where boxes placed from component id sit, board by board. The open
     * board is counted from memory: its latest edits may not be written yet.
     */
    const componentUsage = async (id: string) => {
      const catalogId = CUSTOM_PREFIX + id;
      const open = board();
      const rows = (await repo.catalogUsage(db, catalogId)).filter((r) => r.boardId !== open?.id);
      const here = open?.elements.filter((e) => e.catalogId === catalogId).length ?? 0;
      if (open && here) rows.unshift({ boardId: open.id, name: open.name, count: here });
      return rows;
    };

    // ── designs: logos and icons the user drew ──────────────────────────

    const loadDesigns = async () => {
      const list = await repo.listDesigns(db);
      batch(() => {
        setDesigns(list);
        // Components refer to a design by id and draw whatever it is now.
        setDesignIcons(new Map(list.map((d) => [d.id, designDataUrl(d.doc)] as const)));
      });
    };

    /** A new, empty design, not yet stored: the editor saves it. */
    const draftDesign = (): Design => ({
      id: newId('design', new Set(designs().map((d) => d.id))),
      name: 'Untitled design',
      doc: emptyDoc(),
    });

    const saveDesign = async (d: Pick<Design, 'id' | 'name' | 'doc'>) => {
      try {
        await repo.saveDesign(db, { ...d, name: cleanName(d.name) });
        persister.schedule();
        await loadDesigns();
        return true;
      } catch (e) {
        fail(e, 'could not save the design: ');
        return false;
      }
    };

    const renameDesign = async (id: string, name: string) => {
      if (!(await repo.renameDesign(db, id, name))) return false;
      persister.schedule();
      await loadDesigns();
      return true;
    };

    /** Components that draw this design; they show their badge once it is gone. */
    const designUsers = (id: string) => customComponents().filter((c) => c.design === id);

    const deleteDesign = async (id: string) => {
      await repo.deleteDesign(db, id);
      persister.schedule();
      await loadDesigns();
    };

    // ── navigation ──────────────────────────────────────────────────────

    const drill = (id: string) => {
      if (hierarchy().children.get(id)?.length) {
        batch(() => {
          setFocus(id);
          setSelection(null);
        });
        return true;
      }
      return false;
    };

    const up = () => {
      const f = focus();
      if (f === null) return false;
      batch(() => {
        setFocus(parentOf(hierarchy(), f));
        setSelection({ kind: 'element', id: f });
      });
      return true;
    };

    /**
     * From the bird's-eye view back to levels, at the element: inside it if it
     * is a group, else at its level with it selected.
     */
    /**
     * Lays the open level out by the board's preset, as one undoable step.
     * Writes the levels view's own x/y, which the user can drag afterwards.
     */
    const arrangeOpenLevel = () => {
      const b = board();
      if (!b) return;
      const key = `arrange:${focus() ?? ''}:${Date.now()}`;
      batch(() => {
        for (const [id, p] of arrangeLevel(hierarchy(), b, focus())) {
          if (!edit({ type: 'moveElement', id, x: p.x, y: p.y }, key)) return;
        }
      });
    };

    /**
     * Lays out what the view shows with ELK (autoArrange.ts), as one undoable
     * step. An edit made while ELK was working wins: a layout of the board as
     * it was is dropped, with a notice, rather than undoing that edit.
     */
    const autoArrange = async () => {
      const b = board();
      if (!b) return;
      let ops: EditOp[];
      try {
        ops = await autoArrangeOps(b, hierarchy(), view(), focus(), openBoxes.open());
      } catch (e) {
        return fail(e, 'could not arrange the board: ');
      }
      if (board() !== b) return setNotice({ kind: 'info', text: 'The board changed while it was being arranged; nothing was moved.' });
      const key = `auto-arrange:${Date.now()}`;
      batch(() => {
        for (const op of ops) if (!edit(op, key)) return;
      });
    };

    const openFromBirdseye = (id: string) => {
      const h = hierarchy();
      if (!h.byId.has(id)) return;
      const group = !!h.children.get(id)?.length;
      batch(() => {
        setView('levels');
        setFocus(group ? id : parentOf(h, id));
        setSelection(group ? null : { kind: 'element', id });
      });
    };

    const focusTo = (id: FocusId) => setFocus(id !== null && !hierarchy().byId.has(id) ? null : id);

    // ── workflows and replay ────────────────────────────────────────────

    const simulateActive = async (): Promise<Trace | null> => {
      const b = board();
      const wf = b?.workflows?.find((w) => w.id === activeWorkflow());
      if (!b || !wf) return null;
      return sim.run(b, wf);
    };

    /** Runs a workflow from the start and records the run. */
    const runWorkflow = async (workflowId: string) => {
      const b = board();
      if (!b) return;
      setActiveWorkflow(workflowId);
      setRunning(true);
      try {
        const t = await simulateActive();
        if (!t) return fail(`no workflow ${workflowId}`);
        await repo.saveRun(db, b.id, { id: newId('run'), workflowId, seed: t.seed, trace: t });
        persister.schedule();
        batch(() => {
          setTrace(t);
          setTimeline((s) => timelineReducer(s, { type: 'load', length: t.frames.length }));
        });
        await loadRuns();
      } catch (e) {
        fail(e, 'run failed: ');
      } finally {
        setRunning(false);
      }
    };

    /**
     * The hot re-run: after an edit, replay the same workflow and keep the
     * cursor, so the user sees what their change did at the hop they were on.
     * Not recorded as a run — a run is what the user asked for.
     */
    let rerunSeq = 0;
    const rerun = async () => {
      const seq = ++rerunSeq;
      try {
        const t = await simulateActive();
        if (!t || seq !== rerunSeq) return;
        batch(() => {
          setTrace(t);
          setTimeline((s) => timelineReducer(s, { type: 'load', length: t.frames.length, keepCursor: true }));
        });
      } catch (e) {
        if (seq === rerunSeq) fail(e, 're-run failed: ');
      }
    };

    // Typing in a script is an edit per keystroke; replay once typing pauses.
    let rerunTimer: ReturnType<typeof setTimeout> | null = null;
    const rerunSoon = () => {
      if (rerunTimer) clearTimeout(rerunTimer);
      rerunTimer = setTimeout(() => {
        rerunTimer = null;
        void rerun();
      }, deps.rerunDelayMs ?? 250);
    };

    const loadRuns = async () => {
      const b = board();
      const wf = activeWorkflow();
      setRuns(b && wf ? await repo.listRuns(db, b.id, wf) : []);
    };

    const selectWorkflow = async (workflowId: string | null) => {
      batch(() => {
        setActiveWorkflow(workflowId);
        setTrace(null);
        setTimeline(initialTimeline());
      });
      await loadRuns();
    };

    const openRun = async (runId: string) => {
      const b = board();
      if (!b) return;
      const t = await repo.loadRun(db, b.id, runId);
      if (!t) return fail('that run no longer exists');
      batch(() => {
        setActiveWorkflow(t.workflowId);
        setTrace(t);
        setTimeline((s) => timelineReducer(s, { type: 'load', length: t.frames.length }));
      });
    };

    const deleteRun = async (runId: string) => {
      const b = board();
      if (!b) return;
      await repo.deleteRun(db, b.id, runId);
      persister.schedule();
      await loadRuns();
    };

    const replay = (a: TimelineAction) => {
      setTimeline((s) => timelineReducer(s, a));
      const f = frame();
      // Bird's-eye shows every box already; following would only change the level view behind it.
      if (follow() && f && view() !== 'birdseye') {
        const want = focusShowing(hierarchy(), f.to && (f.kind === 'descend' || f.kind === 'send') ? f.to : f.at);
        if (want !== focus()) setFocus(want);
      }
    };

    return {
      dispose,
      // state
      boards, board, history, hierarchy, focus, selection, mode, view, notice, canUndo, canRedo,
      trace, timeline, frame, lanesInFlight, activeWorkflow, runs, running, follow, autoRerun,
      // setters for plain UI state
      setMode, tool, setTool, setView: (v: View) => setView(v), openFromBirdseye, setSelection: (s: Scope | null) => setSelection(s), setNotice, setFollow, setAutoRerun,
      // actions
      refresh, open, close, create, createSample, rename, remove, importFile, exportCurrent,
      edit, undo: doUndo, redo: doRedo, flush, place, placeAt, setPlacementHint, setDropPoint, transformIds,
      drill, up, focusTo, arrangeOpenLevel, autoArrange, expanded: openBoxes.open, expandedOrigins: openBoxes.origins,
      toggleExpanded: (id: string) => openBoxes.toggle(id, contentOrigin(hierarchy(), id)),
      runWorkflow, rerun, selectWorkflow, openRun, deleteRun, loadRuns, replay,
      canEditComponents: !!components,
      loadComponents, saveComponent, deleteComponent, pickComponentIcon, componentUsage,
      designs, loadDesigns, draftDesign, saveDesign, renameDesign, deleteDesign, designUsers,
    };
  });
}
