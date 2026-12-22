// A selected arrow's handles, in Edit mode, laid over the canvas in screen
// space: its ends, its corners and "+" dots to add one (straight and curved),
// or one handle per run (bent). The canvas owns the pointer and the camera;
// this turns a press on a handle into the drag the canvas runs.
import { For, Show } from 'solid-js';
import type { Camera } from '../render/camera';
import {
  dragSegment, insertCorner, isHorizontal, moveCorner, moveEnd, removeCorner, routeOf, spanMidpoints,
  type EdgeEdit, type Pins,
} from '../render/connector';
import type { Point } from '../render/geometry';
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

  /** A world point on screen, inside the canvas. */
  const screen = (q: Point) => ({ left: `${q.x * p.camera.k + p.camera.tx}px`, top: `${q.y * p.camera.k + p.camera.ty}px` });
  /** Runs long enough on screen to carry a handle. */
  const runs = (ed: EdgeEdit) => ed.controls.slice(1).flatMap((q, k) => {
    const a = ed.controls[k];
    return Math.hypot(q.x - a.x, q.y - a.y) * p.camera.k >= 18
      ? [{ i: k, at: { x: (a.x + q.x) / 2, y: (a.y + q.y) / 2 }, horizontal: isHorizontal(ed.controls, k) }]
      : [];
  });

  return (
    <div class="route-handles">
      <Show
        when={p.edit.style === 'orthogonal'}
        fallback={
          <>
            <For each={spanMidpoints(p.edit.controls, p.edit.path)}>
              {(at, i) => (
                <div
                  class="route-handle route-insert"
                  role="button"
                  aria-label="Drag to add a corner here"
                  title="Drag to add a corner here"
                  style={screen(at)}
                  onPointerDown={(e) => onInsertDown(i(), e)}
                />
              )}
            </For>
            <For each={p.edit.controls.slice(1, -1)}>
              {(at, i) => (
                <div
                  class="route-handle route-corner"
                  role="button"
                  aria-label="Drag to move this corner; double-click to remove it"
                  title="Drag to move this corner; double-click to remove it"
                  style={screen(at)}
                  onPointerDown={(e) => onCornerDown(i() + 1, e)}
                  onDblClick={() => onCornerRemove(i() + 1)}
                />
              )}
            </For>
          </>
        }
      >
        <For each={runs(p.edit)}>
          {(r) => (
            <div
              class="route-handle route-segment"
              classList={{ across: r.horizontal }}
              role="button"
              aria-label={r.horizontal ? 'Drag to move this run up or down' : 'Drag to move this run left or right'}
              title={r.horizontal ? 'Drag to move this run up or down' : 'Drag to move this run left or right'}
              style={screen(r.at)}
              onPointerDown={(e) => onSegmentDown(r.i, e)}
            />
          )}
        </For>
      </Show>
      <For each={['from', 'to'] as const}>
        {(end) => (
          <div
            class="route-handle route-end"
            classList={{ pinned: p.edit.pins[end] }}
            role="button"
            aria-label={`Drag to move where this arrow ${end === 'from' ? 'leaves' : 'arrives'}`}
            title={`Drag to move where this arrow ${end === 'from' ? 'leaves' : 'arrives'}`}
            style={screen(end === 'from' ? p.edit.controls[0] : p.edit.controls[p.edit.controls.length - 1])}
            onPointerDown={(e) => onEndDown(end, e)}
          />
        )}
      </For>
    </div>
  );
}
