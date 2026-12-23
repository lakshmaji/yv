// Draws edges and the packet on a 2D context. Shared by both renderers: the
// HTML-in-Canvas renderer calls it before drawing node elements into the same
// canvas; the overlay renderer calls it on the canvas under the node layer.
import type { Camera } from './camera';
import type { Point } from './geometry';
import { pointAlong } from './route';
import type { ArrowHead } from '../../types';
import type { EdgeLook } from './edgeLook';
import type { Scene, SceneEdge, ScenePacket } from './scene';

export interface PaintTheme {
  edge: string;
  edgeActive: string;
  edgeExternal: string;
  label: string;
  labelFocus: string;
  labelPlate: string;
  packet: string;
  packetResponse: string;
  packetError: string;
  font: string;
}

export const defaultTheme: PaintTheme = {
  edge: '#3d444d',
  edgeActive: '#58a6ff',
  edgeExternal: '#30363d',
  label: '#8b949e',
  labelFocus: '#e6edf3',
  labelPlate: 'rgba(13, 17, 23, 0.9)',
  packet: '#58a6ff',
  packetResponse: '#3fb950',
  packetError: '#f85149',
  font: '11px ui-monospace, SFMono-Regular, Menlo, monospace',
};

/** The subset of CanvasRenderingContext2D used here, so tests can record calls. */
export type Paintable = Pick<
  CanvasRenderingContext2D,
  'save' | 'restore' | 'setTransform' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'fill' | 'arc' |
  'setLineDash' | 'fillText' | 'fillRect' | 'closePath' | 'measureText' | 'arcTo'
> & {
  strokeStyle: CanvasRenderingContext2D['strokeStyle'];
  fillStyle: CanvasRenderingContext2D['fillStyle'];
  lineWidth: number;
  lineCap: CanvasLineCap;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  globalAlpha: number;
};

export function applyCamera(ctx: Paintable, cam: Camera, dpr: number) {
  ctx.setTransform(cam.k * dpr, 0, 0, cam.k * dpr, cam.tx * dpr, cam.ty * dpr);
}

/** Line widths, Excalidraw's three. */
export const WIDTHS: Record<EdgeLook['width'], number> = { thin: 1.5, bold: 3, extra: 5 };

/** The dash pattern for a style, scaled with the line so dots stay dots. */
export function dashFor(style: EdgeLook['dash'], width: number): number[] {
  const k = Math.max(1, width / 1.5);
  if (style === 'dashed') return [6 * k, 5 * k];
  if (style === 'dotted') return [0.1, 4 * k];
  return [];
}

/**
 * One end of an arrow: tip is where the line meets the box, from the point
 * before it, so the head points along the last run.
 */
function drawHead(ctx: Paintable, kind: ArrowHead, tip: Point, from: Point, size: number) {
  // A path of zero length has no direction: a head there would point right
  // whatever the arrow means, so it gets none.
  if (kind === 'none' || (tip.x === from.x && tip.y === from.y)) return;
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const wing = (s: number) => ({ x: tip.x - size * Math.cos(ang + s), y: tip.y - size * Math.sin(ang + s) });
  ctx.setLineDash([]);
  ctx.beginPath();
  if (kind === 'triangle') {
    const l = wing(-0.4), r = wing(0.4);
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'arrow') {
    const l = wing(-0.5), r = wing(0.5);
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
  } else if (kind === 'dot') {
    ctx.arc(tip.x, tip.y, size * 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // A bar square to the line, across its end.
    const h = size * 0.6, px = -Math.sin(ang) * h, py = Math.cos(ang) * h;
    ctx.moveTo(tip.x + px, tip.y + py);
    ctx.lineTo(tip.x - px, tip.y - py);
    ctx.stroke();
  }
}

/** How round an elbow's corners are, at most. */
export const CORNER = 8;

/**
 * The line through pts, each corner rounded by up to r — never more than
 * half of either run beside it, so a short run between two corners still
 * reads as a run and the line still reaches every point it bends at.
 */
export function tracePath(ctx: Pick<Paintable, 'moveTo' | 'lineTo' | 'arcTo'>, pts: readonly Point[], r: number) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i + 1 < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], n = pts[i + 1];
    const k = Math.min(r, Math.hypot(q.x - p.x, q.y - p.y) / 2, Math.hypot(n.x - q.x, n.y - q.y) / 2);
    if (k > 0.5) ctx.arcTo(q.x, q.y, n.x, n.y, k);
    else ctx.lineTo(q.x, q.y);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
}

/**
 * Where the last run of a path starts: the latest point before the tip that
 * is not the tip itself. A hand-drawn corner on a pinned end repeats the
 * tip, and a zero-length run has no direction to point the head along.
 */
export function runInto(pts: readonly Point[]): Point {
  const tip = pts[pts.length - 1];
  for (let i = pts.length - 2; i >= 0; i--) {
    if (pts[i].x !== tip.x || pts[i].y !== tip.y) return pts[i];
  }
  return pts[0];
}

function drawEdge(ctx: Paintable, e: SceneEdge, theme: PaintTheme) {
  const pts = e.points.length >= 2 ? e.points : [e.a, e.b];
  ctx.save();
  ctx.strokeStyle = e.color ?? (e.active ? theme.edgeActive : e.external ? theme.edgeExternal : theme.edge);
  ctx.fillStyle = ctx.strokeStyle;
  // A coloured arrow is quieter until a packet uses it, so the lit one stands
  // out; with a selection, everything off it fades right back.
  const focus = e.emphasis === 'focus';
  ctx.globalAlpha = e.emphasis === 'dim' ? 0.1 : focus ? 1 : e.color && !e.active ? (e.external ? 0.45 : 0.75) : 1;
  if (focus && !e.color) ctx.strokeStyle = ctx.fillStyle = theme.edgeActive;
  const base = WIDTHS[e.look.width];
  ctx.lineWidth = focus ? base + 2 : e.active ? base + (e.color ? 1.5 : 1) : base;
  ctx.lineCap = e.look.dash === 'dotted' ? 'round' : 'butt';
  ctx.setLineDash(dashFor(e.look.dash, ctx.lineWidth));
  ctx.beginPath();
  tracePath(ctx, pts, e.look.round ? CORNER : 0);
  ctx.stroke();

  // The heads, along the first and the last run; they grow with the line.
  ctx.lineCap = 'round';
  const size = 6 + 2 * base;
  drawHead(ctx, e.look.end, pts[pts.length - 1], runInto(pts), size);
  drawHead(ctx, e.look.start, pts[0], runInto([...pts].reverse()), size);

  // A faded arrow's label would only add to the clutter the fading removes.
  if (e.label && e.emphasis !== 'dim') {
    const mid = pointAlong(pts, 0.5);
    ctx.globalAlpha = 1;
    ctx.font = theme.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    if (focus) {
      // On a plate, so it reads over whatever it crosses.
      const w = ctx.measureText(e.label).width + 8;
      ctx.fillStyle = theme.labelPlate;
      ctx.fillRect(mid.x - w / 2, mid.y - 19, w, 16);
    }
    ctx.fillStyle = focus ? theme.labelFocus : theme.label;
    ctx.fillText(e.label, mid.x, mid.y - 4);
  }
  ctx.restore();
}

/** The stepped packet has a halo; another lane's is a smaller, dimmer dot. */
function drawPacket(ctx: Paintable, p: ScenePacket, theme: PaintTheme, background = false) {
  ctx.save();
  ctx.fillStyle = p.error ? theme.packetError : p.response ? theme.packetResponse : theme.packet;
  if (!background) {
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(p.pos.x, p.pos.y, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = background ? 0.7 : 1;
  ctx.beginPath();
  ctx.arc(p.pos.x, p.pos.y, background ? 5 : 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function paintEdges(ctx: Paintable, scene: Scene, theme: PaintTheme = defaultTheme) {
  for (const e of scene.edges) drawEdge(ctx, e, theme);
}

export function paintPacket(ctx: Paintable, scene: Scene, theme: PaintTheme = defaultTheme) {
  for (const o of scene.others) drawPacket(ctx, o, theme, true);
  if (scene.packet) drawPacket(ctx, scene.packet, theme);
}
