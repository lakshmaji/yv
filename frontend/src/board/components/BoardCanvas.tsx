// The zoomable canvas: picks a renderer, owns the camera, and turns pointer
// input into navigation and edits. Everything it shows comes from the pure
// Scene; everything it changes goes through the store.
import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show, untrack } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { isUnder, type FocusId } from '../model/hierarchy';
import { newId } from '../model/ids';
import { takenIds } from '../model/versions';
import { getEntry } from '../catalog/registry';
import { centerOn, fitClear, identity, lerpCamera, pan, reveal, screenToWorld, zoomAt, type Camera } from '../render/camera';
import { chooseRenderMode } from '../render/detect';
import {
  dragSegment, insertCorner, moveCorner, spanAt, nearestSpan, routeOf,
  type EdgeEdit, type Pins,
} from '../render/connector';
import { CARD, dropAt } from '../render/drop';
import { layoutOpen } from '../render/expand';
import { center, type Point } from '../render/geometry';
import { edgeAt } from '../render/hit';
import { applyHighlight, highlightFor } from '../render/highlight';
import { anchorBirdsEye } from '../render/anchor';
import { buildBirdsEyeScene, buildScene, focusShowing, type Scene } from '../render/scene';
import { useBoard } from './context';
import { createReducedMotion } from './motion';
import Legend, { legendCorner } from './Legend';
import { panelsOver } from './panelsOver';
import RouteHandles, { type RouteShape } from './RouteHandles';
import ArrowPanel from './ArrowPanel';
import StylePanel from './StylePanel';
import ToolStrip from './ToolStrip';
import NodeCard from './NodeCard';
import NodeMenu, { createNodeMenu } from './NodeMenu';
import { createOpenEcho } from './openEcho';
import { createPlayback } from './playback';
import { leaveField } from './leaveField';
import { clickSpot } from './clickPlacement';
import { boxMenu } from './boxActions';
import { DomOverlaySurface, HtmlInCanvasSurface } from './surfaces';


const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export default function BoardCanvas(props: { active: () => boolean }) {
  const s = useBoard();
  const reduced = createReducedMotion();
  const renderMode = chooseRenderMode(document);

  let host!: HTMLDivElement;
  const [size, setSize] = createSignal({ w: 0, h: 0 });
  const [camera, setCamera] = createSignal<Camera>(identity);
  const progress = createPlayback(s, props.active, reduced);
  const [connect, setConnect] = createSignal<{ from: string; to: Point } | null>(null);
  let userMoved = false;

  // The levels view's boxes, with what is open expanded in place. Its own memo
  // so a replay, which rebuilds the scene every frame, does not lay it out again.
  const levels = createMemo(() =>
    s.view() === 'birdseye' ? null : layoutOpen(s.hierarchy(), s.focus(), s.expanded(), s.expandedOrigins()));
  const scene = createMemo(() => {
    const b = s.board();
    if (!b) return null;
    const f = s.frame() ?? undefined;
    const laid = levels();
    const sc = !laid
      ? buildBirdsEyeScene(b, s.hierarchy(), f, progress(), s.lanesInFlight())
      : buildScene(b, s.hierarchy(), s.focus(), f, progress(), s.lanesInFlight(), s.expanded(), laid);
    return applyHighlight(sc, highlightFor(sc, s.hierarchy(), s.selection()));
  });
  // The selected arrow's handles, in Edit mode, when it stands for one relation.
  const editing = createMemo(() => {
    const sel = s.selection();
    if (s.mode() !== 'edit' || sel?.kind !== 'relation') return null;
    return scene()?.edges.find((e) => e.edit?.relationId === sel.id)?.edit ?? null;
  });
  const nodeIds = createMemo(() => scene()?.nodes.map((n) => n.id) ?? [], [], { equals: sameIds });
  const nodeById = createMemo(() => new Map(scene()?.nodes.map((n) => [n.id, n]) ?? []));

  const toWorld = (e: { clientX: number; clientY: number }): Point => {
    const r = host.getBoundingClientRect();
    return screenToWorld(camera(), { x: e.clientX - r.left, y: e.clientY - r.top });
  };

  // ── size ──────────────────────────────────────────────────────────────
  onMount(() => {
    const measure = () => setSize({ w: host.clientWidth, h: host.clientHeight });
    measure();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure);
      ro.observe(host);
      onCleanup(() => ro.disconnect());
    }
  });

  // ── camera: fit on focus change, with a drill tween ───────────────────
  let raf = 0;
  let heading: Camera | undefined; // where a running tween ends
  const cancelTween = () => {
    if (raf) cancelAnimationFrame(raf);
    heading = undefined;
  };
  onCleanup(cancelTween);

  const tween = (from: Camera, to: Camera, ms = 320) => {
    cancelTween();
    if (reduced() || typeof requestAnimationFrame !== 'function') return setCamera(to);
    heading = to;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setCamera(lerpCamera(from, to, t));
      if (t < 1) raf = requestAnimationFrame(step);
      else heading = undefined;
    };
    setCamera(from);
    raf = requestAnimationFrame(step);
  };

  /** The camera that shows the whole of sc, clear of the legend. */
  const fitted = (sc: Scene, v: { w: number; h: number }) =>
    fitClear(sc.bounds, sc.nodes.filter((n) => !n.frame).map((n) => n.rect), v, legendCorner(host));

  const fit = () => {
    const sc = untrack(scene);
    if (!sc || !size().w) return;
    userMoved = false;
    setCamera(fitted(sc, size()));
  };

  let lastFocus: FocusId | undefined;
  let lastBoard: string | undefined;
  let lastView = untrack(s.view);
  // A memo, so an edit (a new board object, same id) is not a new board:
  // read through s.board() directly, every drag would refit the camera.
  const boardId = createMemo(() => s.board()?.id);
  createEffect(
    on([() => s.focus(), boardId, () => s.view()], ([focus, boardId, view]) => {
      const sc = untrack(scene);
      const v = untrack(size);
      if (!sc || !v.w) return;
      const target = fitted(sc, v);
      const prev = lastFocus;
      const sameBoard = lastBoard === boardId;
      const viewChanged = lastView !== view;
      lastFocus = focus;
      lastBoard = boardId;
      lastView = view;
      userMoved = false;
      // Switching views, or anything in bird's-eye, fits without the drill tween.
      if (!sameBoard || prev === undefined || viewChanged || view === 'birdseye' || prev === focus) return setCamera(target);
      // Going down zooms in from further out; going up zooms out from closer.
      const h = untrack(s.hierarchy);
      const deeper = focus !== null && (prev === null || isUnder(h, focus, prev));
      const mid = { x: v.w / 2, y: v.h / 2 };
      tween(zoomAt(target, mid, deeper ? 0.55 : 1.8), target);
    }),
  );
  // First real size, and resizes while the user has not moved the view.
  createEffect(on(size, (v) => {
    if (v.w && (!userMoved || lastFocus === undefined)) {
      if (lastFocus === undefined) {
        lastFocus = untrack(s.focus);
        lastBoard = untrack(() => s.board()?.id);
      }
      fit();
    }
  }));

  // ── pointer: pan, select edges ────────────────────────────────────────
  /**
   * Follows one pointer from a press until it lifts or the browser cancels
   * it. Moves from any other pointer are ignored, and a canvas unmounted
   * mid-drag drops its listeners rather than editing a board it no longer
   * shows. `end` gets null when the pointer was cancelled. Returns the
   * function that stops following, without calling `end`.
   */
  const stops = new Set<() => void>();
  onCleanup(() => [...stops].forEach((stop) => stop()));
  const follow = (e: PointerEvent, move: (ev: PointerEvent) => void, end?: (ev: PointerEvent | null) => void) => {
    const id = e.pointerId;
    const onMove = (ev: PointerEvent) => { if (ev.pointerId === id) move(ev); };
    const onUp = (ev: PointerEvent) => { if (ev.pointerId === id) { stop(); end?.(ev); } };
    const onCancel = (ev: PointerEvent) => { if (ev.pointerId === id) { stop(); end?.(null); } };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      stops.delete(stop);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    stops.add(stop);
    return stop;
  };

  const onBackgroundPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    if (s.mode() === 'edit') {
      // In Edit mode an arrow is grabbed where it is pressed: a bent arrow by
      // the run under the pointer, a straight or curved one by a new corner.
      const sc = scene();
      const hit = sc && edgeAt(sc, toWorld(e), 8 / camera().k);
      if (hit?.edit) {
        const ed = hit.edit;
        s.setSelection({ kind: 'relation', id: ed.relationId });
        const at = toWorld(e);
        const i = ed.style === 'orthogonal' ? nearestSpan(ed.controls, at) : spanAt(ed.controls, ed.path, at);
        if (ed.style === 'orthogonal') dragRoute(e, ed, (d) => dragSegment(ed.controls, i, d, ed.a, ed.b), { from: true, to: true });
        else {
          const withCorner = insertCorner(ed.controls, i, at);
          dragRoute(e, ed, (_, p) => moveCorner(withCorner, i + 1, p), ed.pins);
        }
        return;
      }
    }
    // No text selection while panning, in WebKit as in Chromium.
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY };
    let last = start;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 3) moved = true;
      if (!moved) return;
      setCamera((c) => pan(c, ev.clientX - last.x, ev.clientY - last.y));
      last = { x: ev.clientX, y: ev.clientY };
      userMoved = true;
    };
    follow(e, move, (ev) => {
      if (moved || !ev || echo.swallows(ev)) return;
      const sc = scene();
      const hit = sc && edgeAt(sc, toWorld(ev), 8 / camera().k);
      s.setSelection(hit ? { kind: 'relation', id: hit.relationIds[0] } : null);
    });
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    nodeMenu.close();
    const r = host.getBoundingClientRect();
    setCamera((c) => zoomAt(c, { x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-e.deltaY * 0.0015)));
    userMoved = true;
  };

  // ── nodes: open, select, move, connect ────────────────────────────────
  let suppressClick = false;
  const echo = createOpenEcho();

  const onActivate = (id: string, e: MouseEvent) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const n = nodeById().get(id);
    if (!n || echo.swallows(e)) return;
    // Bird's-eye shows every level already: a click only selects.
    if (s.view() === 'birdseye') return s.setSelection({ kind: 'element', id });
    if (n.ghost) {
      // A neighbour from outside: go to where it lives.
      s.focusTo(focusShowing(s.hierarchy(), id));
      s.setSelection({ kind: 'element', id });
      return echo.opened(e);
    }
    // An expanded box is already open where it is: a click on its strip selects it.
    if (s.mode() !== 'edit' && !n.frame && s.drill(id)) return echo.opened(e);
    s.setSelection({ kind: 'element', id });
  };

  // ── the right-click menu (levels view) ────────────────────────────────
  const nodeMenu = createNodeMenu(
    () => host,
    // A neighbour drawn faded is not edited from here.
    (id) => { const n = nodeById().get(id); return !!n && !n.ghost; },
    // Leaving the board tab too: the board stays mounted, hidden, and a menu
    // left open there would swallow the next Escape meant for another view.
    () => [s.view(), boardId(), s.focus(), props.active()],
  );

  // A double-click, or Enter.
  const onOpen = (id: string, e?: MouseEvent) => {
    if (e && echo.swallows(e)) return;
    if (s.view() === 'birdseye') s.openFromBirdseye(id);
    else if (!s.drill(id)) return s.setSelection({ kind: 'element', id });
    if (e) echo.opened(e);
  };

  const onDragStart = (id: string, e: PointerEvent) => {
    const n = nodeById().get(id);
    if (!n) return;
    // With the line tool a press on any box, in either view, draws an arrow from it.
    if (s.tool() === 'line') return onConnectStart(id, e);
    // WebKit (the macOS and Linux webviews) otherwise starts a text selection
    // or a native drag on the box's name or badge, which cancels the pointer
    // events: the box never moves and the press ends as a click.
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY };
    // Bird's-eye stores its own position, relative to the parent frame, and
    // leaves the levels view's x/y alone.
    const birdseye = s.view() === 'birdseye';
    // Levels: the box's stored x/y on its own level, which is not where it is
    // drawn when a box expanded in place has pushed it aside or holds it.
    const origin = n.offset ?? { x: n.rect.x, y: n.rect.y };
    const key = `drag:${id}:${performance.now()}`;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.x) / camera().k;
      const dy = (ev.clientY - start.y) / camera().k;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      const x = Math.round(origin.x + dx), y = Math.round(origin.y + dy);
      if (!birdseye) return s.edit({ type: 'moveElement', id, x, y }, key);
      const b = s.board();
      if (!b) return;
      // The parent frame grows round the box and may re-centre as it does:
      // store whatever offset keeps the box under the pointer.
      const at = anchorBirdsEye(b, b.elements, id, { x: n.rect.x + dx, y: n.rect.y + dy }, { x, y });
      s.edit({ type: 'setBirdsEye', id, at }, key);
    };
    // Only a release is followed by a click to swallow; a cancelled pointer
    // sends none, and a flag left set would eat the next real click.
    follow(e, move, (ev) => {
      if (moved && ev) suppressClick = true;
    });
  };

  /**
   * Drags part of an arrow: `shape` turns how far the pointer has moved
   * (and where it is) into the arrow's new controls, which are stored as the
   * relation's route. The whole drag is one undo step, and a press that
   * never moves changes nothing.
   */
  const dragRoute = (e: PointerEvent, ed: EdgeEdit, shape: RouteShape, pins: Pins) => {
    e.stopPropagation();
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY };
    const key = `route:${ed.relationId}:${performance.now()}`;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return;
      moved = true;
      const k = camera().k;
      const d = { x: (ev.clientX - start.x) / k, y: (ev.clientY - start.y) / k };
      s.edit({ type: 'setRoute', id: ed.relationId, route: routeOf(shape(d, toWorld(ev)), ed.a, ed.b, pins, ed.ports) }, key);
    };
    follow(e, move);
  };

  const onConnectStart = (from: string, e: PointerEvent) => {
    e.preventDefault();
    setConnect({ from, to: toWorld(e) });
    const move = (ev: PointerEvent) => setConnect({ from, to: toWorld(ev) });
    // Escape mid-drag cancels the arrow, as the hint says, and only that: in
    // the capture phase, so the board's own Escape (leave the level) never
    // sees it, and putting the tool down cannot leave a live gesture behind
    // that a release would still turn into an arrow.
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== 'Escape') return;
      k.stopPropagation();
      k.preventDefault();
      stopFollowing();
      end(null);
    };
    const unKey = () => {
      window.removeEventListener('keydown', onKey, true);
      stops.delete(unKey);
    };
    const end = (ev: PointerEvent | null) => {
      unKey();
      setConnect(null);
      // One arrow per pick of the tool, as in Excalidraw: then back to Select,
      // with the new arrow selected so its style panel is right there.
      s.setTool('select');
      if (!ev) return;
      const target = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)
        ?.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId;
      const b = s.board();
      if (!target || target === from || !b) return;
      const id = newId(`${from}-${target}`, takenIds(b).relations);
      const protocol = getEntry(s.hierarchy().byId.get(from)?.catalogId)?.protocols[0];
      if (s.edit({ type: 'addRelation', relation: { id, from, to: target, protocol } })) {
        s.setSelection({ kind: 'relation', id });
      }
    };
    const stopFollowing = follow(e, move, end);
    window.addEventListener('keydown', onKey, true);
    stops.add(unKey);
  };

  const drawConnect = (ctx: CanvasRenderingContext2D) => {
    const c = connect();
    const n = c && nodeById().get(c.from);
    if (!c || !n) return;
    const a = center(n.rect);
    ctx.save();
    ctx.strokeStyle = '#58a6ff';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.to.x, c.to.y);
    ctx.stroke();
    ctx.restore();
  };

  // ── palette drop ──────────────────────────────────────────────────────
  // The palette drags with pointer events, not HTML5 drag-and-drop: WebKit
  // (the macOS and Linux app) never starts a native drag from a button.
  s.setDropPoint((c) => {
    const r = host.getBoundingClientRect();
    if (c.clientX < r.left || c.clientX > r.right || c.clientY < r.top || c.clientY > r.bottom) return null;
    // Inside the rectangle but under something else: not a drop. That is a
    // dialog laid over the canvas, and equally the panels floating inside it
    // (colours, legend, zoom): only the drawing surface and its boxes take one.
    const hit = document.elementFromPoint?.(c.clientX, c.clientY);
    const surface = hit?.closest('.board-surface');
    if (hit && !(surface && host.contains(surface))) return null;
    return dropAt(levels(), scene(), toWorld(c));
  });

  s.setPlacementHint(() => {
    const spot = clickSpot(host, camera(), size(), scene()?.nodes.map((n) => n.rect) ?? [], levels());
    setCamera(spot.camera);
    return spot.at;
  });

  s.setReveal((id, middle) => {
    const node = untrack(scene)?.nodes.find((n) => n.id === id);
    if (!node) return;
    if (!middle) return void setCamera(reveal(camera(), node.rect, size()));
    // Straight to where a level still opening would end, and there to stay:
    // a later resize must not fit the box back under a panel.
    const at = heading ?? camera();
    cancelTween();
    userMoved = true;
    setCamera(centerOn(at, node.rect, size(), panelsOver(host)));
  });

  const surface = renderMode === 'html-in-canvas' ? HtmlInCanvasSurface : DomOverlaySurface;

  return (
    <div
      class="board-canvas"
      classList={{ 'tool-line': s.tool() === 'line' }}
      ref={host}
      // Ahead of every other handler: the field still belongs to what it did.
      on:pointerdown={{ handleEvent: leaveField, capture: true }}
      onWheel={onWheel}
      // Every drag here is pointer events. A native drag (an image, or a text
      // selection that WebKit drags as a picture of everything selected, which
      // looks like the whole level sliding) is never wanted, and neither is a
      // selection starting on the board; the panels' inputs sit outside it.
      onDragStart={(e) => e.preventDefault()}
      on:selectstart={(e) => {
        if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault();
      }}
    >
      <Show when={scene()}>
        {(sc) => (
          <>
            <Dynamic
              component={surface}
              scene={sc()}
              camera={camera()}
              size={size()}
              overlay={drawConnect}
              nodeIds={nodeIds()}
              nodeRect={(id: string) => nodeById().get(id)?.rect ?? { x: 0, y: 0, w: 0, h: 0 }}
              renderNode={(id: string) => (
                <Show when={nodeById().get(id)}>
                  {(n) => (
                    <NodeCard
                      node={n()}
                      selected={s.selection()?.kind === 'element' && (s.selection() as { id: string }).id === id}
                      editing={s.mode() === 'edit'}
                      connectable={s.mode() === 'edit' && s.view() === 'levels'}
                      style={s.board()?.nodeStyle ?? 'card'}
                      onActivate={onActivate}
                      onOpen={onOpen}
                      onDragStart={onDragStart}
                      onConnectStart={onConnectStart}
                      onMenu={s.view() === 'levels' ? nodeMenu.onMenu : undefined}
                    />
                  )}
                </Show>
              )}
              onBackgroundPointerDown={onBackgroundPointerDown}
            />
            <Show when={sc().nodes.filter((n) => !n.ghost).length === 0}>
              <div class="board-hint">
                Nothing here yet. Drag a component from the palette, or click one to add it.
              </div>
            </Show>
            <Show when={sc().offscreen}>
              {(id) => (
                <div class="board-hint board-hint-packet">
                  The packet is at <b>{s.hierarchy().byId.get(id())?.name ?? id()}</b>, not visible from here.{' '}
                  <button class="link" onClick={() => s.focusTo(focusShowing(s.hierarchy(), id()))}>Go there</button>
                </div>
              )}
            </Show>
          </>
        )}
      </Show>
      <Show when={nodeMenu.menu()}>
        {(m) => (
          <NodeMenu
            at={m().at}
            within={() => host}
            items={boxMenu(s, m().id)}
            onClose={nodeMenu.close}
          />
        )}
      </Show>
      <Show when={editing()}>
        {(ed) => <RouteHandles edit={ed()} camera={camera()} drag={dragRoute} />}
      </Show>
      <Show when={s.board() && s.mode() === 'edit'}>
        <ToolStrip />
      </Show>
      <Legend />
      <StylePanel />
      <ArrowPanel />
      <div class="board-hud" title={renderMode === 'html-in-canvas'
        ? 'Drawn with HTML-in-Canvas'
        : 'This webview has no HTML-in-Canvas, so boxes are HTML laid over a canvas'}>
        <span class="hud-zoom">{Math.round(camera().k * 100)}%</span>
        <button class="hud-btn" onClick={fit} title="Fit to view">Fit</button>
      </div>
    </div>
  );
}
