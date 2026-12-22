// Draws edges and the packet on a 2D context. Shared by both renderers: the
// HTML-in-Canvas renderer calls it before drawing node elements into the same
// canvas; the overlay renderer calls it on the canvas under the node layer.
import type { Camera } from './camera';
import type { Point } from './geometry';
import { pointAlong } from './route';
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
  'setLineDash' | 'fillText' | 'fillRect' | 'closePath' | 'measureText'
> & {
  strokeStyle: CanvasRenderingContext2D['strokeStyle'];
  fillStyle: CanvasRenderingContext2D['fillStyle'];
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  globalAlpha: number;
};

export function applyCamera(ctx: Paintable, cam: Camera, dpr: number) {
  ctx.setTransform(cam.k * dpr, 0, 0, cam.k * dpr, cam.tx * dpr, cam.ty * dpr);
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
  ctx.lineWidth = focus ? 3.5 : e.active ? (e.color ? 3 : 2.5) : 1.5;
  ctx.setLineDash(e.async ? [6, 5] : []);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Arrowhead at the end, along the last run.
  const tip = pts[pts.length - 1];
  const from = runInto(pts);
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const size = 9;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x - size * Math.cos(ang - 0.4), tip.y - size * Math.sin(ang - 0.4));
  ctx.lineTo(tip.x - size * Math.cos(ang + 0.4), tip.y - size * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();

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
