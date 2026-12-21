// Draws edges and the packet on a 2D context. Shared by both renderers: the
// HTML-in-Canvas renderer calls it before drawing node elements into the same
// canvas; the overlay renderer calls it on the canvas under the node layer.
import type { Camera } from './camera';
import type { Scene, SceneEdge, ScenePacket } from './scene';

export interface PaintTheme {
  edge: string;
  edgeActive: string;
  edgeExternal: string;
  label: string;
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
  packet: '#58a6ff',
  packetResponse: '#3fb950',
  packetError: '#f85149',
  font: '11px ui-monospace, SFMono-Regular, Menlo, monospace',
};

/** The subset of CanvasRenderingContext2D used here, so tests can record calls. */
export type Paintable = Pick<
  CanvasRenderingContext2D,
  'save' | 'restore' | 'setTransform' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'fill' | 'arc' |
  'setLineDash' | 'fillText' | 'closePath' | 'measureText'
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

function drawEdge(ctx: Paintable, e: SceneEdge, theme: PaintTheme) {
  ctx.save();
  ctx.strokeStyle = e.active ? theme.edgeActive : e.external ? theme.edgeExternal : theme.edge;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = e.active ? 2.5 : 1.5;
  ctx.setLineDash(e.async ? [6, 5] : []);
  ctx.beginPath();
  ctx.moveTo(e.a.x, e.a.y);
  ctx.lineTo(e.b.x, e.b.y);
  ctx.stroke();

  // Arrowhead at b.
  const ang = Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x);
  const size = 9;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(e.b.x, e.b.y);
  ctx.lineTo(e.b.x - size * Math.cos(ang - 0.4), e.b.y - size * Math.sin(ang - 0.4));
  ctx.lineTo(e.b.x - size * Math.cos(ang + 0.4), e.b.y - size * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();

  if (e.label) {
    ctx.font = theme.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = theme.label;
    ctx.fillText(e.label, (e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2 - 4);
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
