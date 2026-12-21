// A design as an SVG document. Pure: the editor, the side panel, the palette
// and the boxes all draw the same string, through <img>.
import { isColor, SIZE, type DesignDoc, type DesignItem } from './doc';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => String(Math.round(v * 100) / 100);
const color = (c: string) => (isColor(c) ? c : '#000000');

/**
 * A smooth path through the points: straight to the first midpoint, then a
 * quadratic curve to each next midpoint with the point between as control,
 * then straight to the last. One point draws a dot (round caps do the rest).
 */
export function strokePath(points: readonly number[]): string {
  const k = points.length / 2;
  if (k < 1) return '';
  const x = (i: number) => points[i * 2], y = (i: number) => points[i * 2 + 1];
  if (k === 1) return `M${n(x(0))} ${n(y(0))}l0 0`;
  if (k === 2) return `M${n(x(0))} ${n(y(0))}L${n(x(1))} ${n(y(1))}`;
  let d = `M${n(x(0))} ${n(y(0))}`;
  for (let i = 1; i < k - 1; i++) {
    const mx = (x(i) + x(i + 1)) / 2, my = (y(i) + y(i + 1)) / 2;
    d += `Q${n(x(i))} ${n(y(i))} ${n(mx)} ${n(my)}`;
  }
  return d + `L${n(x(k - 1))} ${n(y(k - 1))}`;
}

/** Fonts every desktop has some version of, so text keeps its shape on Linux too. */
export const FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Ubuntu, 'DejaVu Sans', sans-serif";

export function itemSvg(it: DesignItem): string {
  if (it.kind === 'stroke') {
    return `<path d="${strokePath(it.points)}" fill="none" stroke="${color(it.color)}" stroke-width="${n(it.width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  const weight = it.bold ? ' font-weight="700"' : '';
  return `<text x="${n(it.x)}" y="${n(it.y)}" font-size="${n(it.size)}" font-family="${esc(FONT_STACK)}"${weight} fill="${color(it.color)}">${esc(it.text)}</text>`;
}

export function designSvg(doc: DesignDoc): string {
  const bg = doc.background && isColor(doc.background) ? `<rect width="${SIZE}" height="${SIZE}" rx="16" fill="${doc.background}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">${bg}${doc.items.map(itemSvg).join('')}</svg>`;
}

/** For <img src>. UTF-8 percent-encoded rather than base64: shorter and readable in devtools. */
export function designDataUrl(doc: DesignDoc): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(designSvg(doc));
}
