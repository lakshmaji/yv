// The two renderers. Both take the same Scene and camera and render the same
// NodeCards; they differ only in how the boxes reach the screen.
import { createEffect, For, onCleanup, onMount, type JSX } from 'solid-js';
import type { Camera } from '../render/camera';
import { applyCamera, paintEdges, paintPacket } from '../render/paint';
import type { Rect } from '../render/geometry';
import type { Scene } from '../render/scene';

export interface SurfaceProps {
  scene: Scene;
  camera: Camera;
  size: { w: number; h: number };
  /** Extra world-space drawing on top (the connect preview). */
  overlay?: (ctx: CanvasRenderingContext2D) => void;
  /**
   * Ids rather than scene nodes, so a new scene every replay frame updates
   * the existing boxes instead of re-creating them (and losing focus).
   */
  nodeIds: readonly string[];
  nodeRect: (id: string) => Rect;
  renderNode: (id: string) => JSX.Element;
  onBackgroundPointerDown: (e: PointerEvent) => void;
}

const dpr = () => (typeof window !== 'undefined' && window.devicePixelRatio) || 1;

function sizeCanvas(c: HTMLCanvasElement, size: { w: number; h: number }) {
  const r = dpr();
  const w = Math.max(1, Math.round(size.w * r));
  const h = Math.max(1, Math.round(size.h * r));
  // Setting width/height clears the canvas, so only when it changed.
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  c.style.width = `${size.w}px`;
  c.style.height = `${size.h}px`;
}

function clear(ctx: CanvasRenderingContext2D) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

/**
 * HTML positioned over a 2D canvas: edges on a canvas below the boxes, the
 * packet on one above. What WebKit (macOS, Linux) users see.
 */
export function DomOverlaySurface(p: SurfaceProps) {
  let below!: HTMLCanvasElement;
  let above!: HTMLCanvasElement;

  createEffect(() => {
    const ctx = below.getContext('2d');
    sizeCanvas(below, p.size);
    if (!ctx) return;
    clear(ctx);
    applyCamera(ctx, p.camera, dpr());
    paintEdges(ctx, p.scene);
  });
  createEffect(() => {
    const ctx = above.getContext('2d');
    sizeCanvas(above, p.size);
    if (!ctx) return;
    clear(ctx);
    applyCamera(ctx, p.camera, dpr());
    paintPacket(ctx, p.scene);
    p.overlay?.(ctx);
  });

  return (
    <div class="board-surface" data-renderer="dom-overlay" onPointerDown={(e) => e.target === e.currentTarget && p.onBackgroundPointerDown(e)}>
      <canvas ref={below} class="board-layer board-edges" />
      <div
        class="board-nodes"
        style={{ transform: `translate(${p.camera.tx}px, ${p.camera.ty}px) scale(${p.camera.k})` }}
      >
        <For each={p.nodeIds}>
          {(id) => (
            <div
              class="node-slot"
              style={{
                left: `${p.nodeRect(id).x}px`,
                top: `${p.nodeRect(id).y}px`,
                width: `${p.nodeRect(id).w}px`,
                height: `${p.nodeRect(id).h}px`,
              }}
            >
              {p.renderNode(id)}
            </div>
          )}
        </For>
      </div>
      <canvas ref={above} class="board-layer board-packets" />
    </div>
  );
}

/**
 * HTML-in-Canvas: the boxes are `drawable` children of the canvas, drawn into
 * it with drawElementImage on every paint, and the browser keeps their hit
 * testing, focus and accessibility at the drawn position.
 */
export function HtmlInCanvasSurface(p: SurfaceProps) {
  let canvas!: HTMLCanvasElement;
  const slots = new Map<string, HTMLElement>();

  const draw = () => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    sizeCanvas(canvas, p.size);
    if (ctx.reset) ctx.reset();
    else clear(ctx);
    applyCamera(ctx, p.camera, dpr());
    paintEdges(ctx, p.scene);
    for (const n of p.scene.nodes) {
      const el = slots.get(n.id);
      if (el && ctx.drawElementImage) ctx.drawElementImage(el, n.rect.x, n.rect.y, n.rect.w, n.rect.h);
    }
    paintPacket(ctx, p.scene);
    p.overlay?.(ctx);
  };

  onMount(() => {
    canvas.setAttribute('content', 'drawable');
    canvas.onpaint = draw;
  });
  onCleanup(() => {
    if (canvas) canvas.onpaint = null;
  });
  // Scene, camera or size changed: repaint. The browser also fires `paint`
  // on its own when a drawable child's layout or style changes.
  createEffect(() => {
    void p.scene;
    void p.camera;
    void p.size.w;
    if (canvas.requestPaint) canvas.requestPaint();
    else draw();
  });

  return (
    <canvas
      ref={canvas}
      class="board-surface board-layer"
      data-renderer="html-in-canvas"
      onPointerDown={(e) => e.target === e.currentTarget && p.onBackgroundPointerDown(e)}
    >
      <For each={p.nodeIds}>
        {(id) => (
          <div
            ref={(el) => {
              slots.set(id, el);
              onCleanup(() => slots.delete(id));
            }}
            {...{ drawable: '' }}
            class="node-slot drawable"
            style={{ width: `${p.nodeRect(id).w}px`, height: `${p.nodeRect(id).h}px` }}
          >
            {p.renderNode(id)}
          </div>
        )}
      </For>
    </canvas>
  );
}
