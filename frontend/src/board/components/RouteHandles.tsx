// A selected arrow's handles, in Edit mode, laid over the canvas in screen
// space: its ends, its corners and "+" dots to add one (straight and curved),
// or one handle per run (bent). The canvas owns the pointer and the camera;
// this turns a press on a handle into the drag the canvas runs.
//
// Every handle is also a focusable button the keyboard can work
// (render/routeKeys.ts): arrows move it, Enter on a "+" adds a corner,
// Delete takes a corner away. The lists are <Index>, not <For>: each edit
// makes new points, and a recreated handle would drop the focus after one
// key.
import { createSignal, For, Index, Show } from 'solid-js';
import type { Camera } from '../render/camera';
import {
  dragSegment, insertCorner, isHorizontal, moveCorner, moveEnd, removeCorner, routeOf, spanMidpoints,
  type EdgeEdit, type Pins,
} from '../render/connector';
import type { Point } from '../render/geometry';
import { handleId, routeKey, type RouteHandle } from '../render/routeKeys';
import { useBoard } from './context';

/** Turns how far the pointer moved (and where it is) into the arrow's new controls. */
export type RouteShape = (d: Point, p: Point) => Point[];

export default function RouteHandles(p: {
  edit: EdgeEdit;
  camera: Camera;
  /** Runs a drag of part of the arrow, from the press `e`. */
  drag: (e: PointerEvent, ed: EdgeEdit, shape: RouteShape, pins: Pins) => void;
}) {
  const s = useBoard();

  const onSegmentDown = (i: number, e: PointerEvent) => {
    const ed = p.edit;
    if (e.button === 0) p.drag(e, ed, (d) => dragSegment(ed.controls, i, d, ed.a, ed.b), { from: true, to: true });
  };
  const onCornerDown = (i: number, e: PointerEvent) => {
    const ed = p.edit;
    if (e.button === 0) p.drag(e, ed, (_, at) => moveCorner(ed.controls, i, at), ed.pins);
  };
  const onInsertDown = (i: number, e: PointerEvent) => {
    const ed = p.edit;
    if (e.button !== 0) return;
    const withCorner = insertCorner(ed.controls, i, spanMidpoints(ed.controls, ed.path)[i]);
    p.drag(e, ed, (_, at) => moveCorner(withCorner, i + 1, at), ed.pins);
  };
  const onCornerRemove = (i: number) => {
    const ed = p.edit;
    s.edit({ type: 'setRoute', id: ed.relationId, route: routeOf(removeCorner(ed.controls, i), ed.a, ed.b, ed.pins, ed.ports) });
  };
  const onEndDown = (end: 'from' | 'to', e: PointerEvent) => {
    const ed = p.edit;
    if (e.button !== 0) return;
    // An end that has been dragged stays where it was put; a bent arrow keeps both.
    const pins = ed.style === 'orthogonal' ? { from: true, to: true } : { ...ed.pins, [end]: true };
    p.drag(e, ed, (_, at) => moveEnd(ed.controls, end, end === 'from' ? ed.a : ed.b, at), pins);
  };

  // Native, not delegated: stopping it here keeps the board's own keys
  // (Delete removes the arrow, arrows step a replay) from acting too.
  const onKey = (h: RouteHandle) => (e: KeyboardEvent) => {
    const ed = p.edit;
    const next = routeKey(ed, h, e.key, e.shiftKey);
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    setKept(next.focus ?? null);
    s.edit({ type: 'setRoute', id: ed.relationId, route: routeOf(next.controls, ed.a, ed.b, next.pins, ed.ports) });
    // <Index> keeps focus on the same slot, but an edit can renumber the
    // handles (a stub before a moved run, a new corner): follow the one the
    // key acted on, or the next key would move whatever took its slot.
    if (next.focus) root?.querySelector<HTMLElement>(`[data-handle="${handleId(next.focus)}"]`)?.focus();
  };

  // The run the keyboard is moving keeps its handle even when the move
  // makes it too short to carry one, so focus always has somewhere to be.
  const [kept, setKept] = createSignal<RouteHandle | null>(null);
  const isKept = (k: number) => {
    const h = kept();
    return h?.kind === 'segment' && h.i === k;
  };
  const onFocusOut = (e: FocusEvent) => {
    if (!root?.contains(e.relatedTarget as Node | null)) setKept(null);
  };

  let root: HTMLDivElement | undefined;

  /** A world point on screen, inside the canvas. */
  const screen = (q: Point) => ({ left: `${q.x * p.camera.k + p.camera.tx}px`, top: `${q.y * p.camera.k + p.camera.ty}px` });
  /** Runs long enough on screen to carry a handle. */
  const runs = (ed: EdgeEdit) => ed.controls.slice(1).flatMap((q, k) => {
    const a = ed.controls[k];
    return Math.hypot(q.x - a.x, q.y - a.y) * p.camera.k >= 18 || isKept(k)
      ? [{ i: k, at: { x: (a.x + q.x) / 2, y: (a.y + q.y) / 2 }, horizontal: isHorizontal(ed.controls, k) }]
      : [];
  });

  return (
    <div class="route-handles" ref={root} onFocusOut={onFocusOut}>
      <Show
        when={p.edit.style === 'orthogonal'}
        fallback={
          <>
            <Index each={spanMidpoints(p.edit.controls, p.edit.path)}>
              {(at, i) => (
                <div
                  class="route-handle route-insert"
                  data-handle={handleId({ kind: 'insert', i })}
                  role="button"
                  tabindex="0"
                  aria-label="Add a corner here: drag, or press Enter"
                  title="Drag to add a corner here"
                  style={screen(at())}
                  onPointerDown={(e) => onInsertDown(i, e)}
                  on:keydown={onKey({ kind: 'insert', i })}
                />
              )}
            </Index>
            <Index each={p.edit.controls.slice(1, -1)}>
              {(at, i) => (
                <div
                  class="route-handle route-corner"
                  data-handle={handleId({ kind: 'corner', i: i + 1 })}
                  role="button"
                  tabindex="0"
                  aria-label="Corner: drag or press the arrow keys to move it; double-click or Delete removes it"
                  title="Drag to move this corner; double-click to remove it"
                  style={screen(at())}
                  onPointerDown={(e) => onCornerDown(i + 1, e)}
                  onDblClick={() => onCornerRemove(i + 1)}
                  on:keydown={onKey({ kind: 'corner', i: i + 1 })}
                />
              )}
            </Index>
          </>
        }
      >
        <Index each={runs(p.edit)}>
          {(r) => (
            <div
              class="route-handle route-segment"
              data-handle={handleId({ kind: 'segment', i: r().i })}
              classList={{ across: r().horizontal }}
              role="button"
              tabindex="0"
              aria-label={r().horizontal ? 'Run: drag or press up or down to move it' : 'Run: drag or press left or right to move it'}
              title={r().horizontal ? 'Drag to move this run up or down' : 'Drag to move this run left or right'}
              style={screen(r().at)}
              onPointerDown={(e) => onSegmentDown(r().i, e)}
              on:keydown={(e) => onKey({ kind: 'segment', i: r().i })(e)}
            />
          )}
        </Index>
      </Show>
      <For each={['from', 'to'] as const}>
        {(end) => (
          <div
            class="route-handle route-end"
            data-handle={handleId({ kind: 'end', end })}
            classList={{ pinned: p.edit.pins[end] }}
            role="button"
            tabindex="0"
            aria-label={`Where this arrow ${end === 'from' ? 'leaves' : 'arrives'}: drag or press the arrow keys to move it`}
            title={`Drag to move where this arrow ${end === 'from' ? 'leaves' : 'arrives'}`}
            style={screen(end === 'from' ? p.edit.controls[0] : p.edit.controls[p.edit.controls.length - 1])}
            onPointerDown={(e) => onEndDown(end, e)}
            on:keydown={onKey({ kind: 'end', end })}
          />
        )}
      </For>
    </div>
  );
}
