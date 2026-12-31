// A box's colours: its own, else (when the board fills components) its
// component's, else the theme's. Colours are written into inline styles, so only #rgb /
// #rrggbb (or a fill's "transparent") ever leaves this module — whatever the
// board file or database held.
import type { Board, BoardElement, BoxColors } from '../../types';
import type { ComponentKind } from '../catalog/types';
import { HEX_COLOR, isFill, isSolid, TRANSPARENT } from '../model/edits';

/**
 * Each kind's colour: its badge's, and a filled box's background. board.css
 * gives [data-kind] the same values as --kind; a test keeps the two equal.
 */
export const KIND_COLORS: Record<ComponentKind, string> = {
  person: '#8b949e', external: '#8b949e', device: '#8b949e',
  dns: '#a371f7', cdn: '#a371f7', waf: '#a371f7',
  gateway: '#58a6ff', lb: '#58a6ff', ingress: '#58a6ff',
  network: '#39c5cf', cluster: '#39c5cf',
  service: '#3fb950', pod: '#3fb950', function: '#3fb950', vm: '#3fb950', ws: '#3fb950', orchestrator: '#3fb950',
  worker: '#56d364', job: '#56d364',
  queue: '#d29922', topic: '#d29922', stream: '#d29922',
  cache: '#f0883e',
  db: '#db61a2', store: '#db61a2',
  identity: '#f85149',
};

const valid = (c: string | undefined) => (c && HEX_COLOR.test(c) ? c : undefined);
const validFill = (c: string | undefined) => (c && isFill(c) ? c : undefined);

/** "Use fill colour": until the board says, on in icon style and off in card style. */
export const fillsByKind = (b: Pick<Board, 'fillComponents' | 'nodeStyle'> | null | undefined): boolean =>
  b?.fillComponents ?? b?.nodeStyle === 'icon';

/**
 * The colours a box is drawn with; a missing one means the theme's. A box
 * with children (a container, a frame) is never filled with its kind's
 * colour: it holds other boxes, and a solid one would bury them.
 */
export function boxColors(
  el: BoardElement, kind: ComponentKind | undefined, hasChildren: boolean, fillComponents = false,
): BoxColors {
  const out: BoxColors = {};
  const byKind = fillComponents && !hasChildren && kind ? KIND_COLORS[kind] : undefined;
  const fill = validFill(el.fill) ?? byKind;
  const stroke = valid(el.stroke);
  if (fill) out.fill = fill;
  if (stroke) out.stroke = stroke;
  return out;
}

/** #rgb → #rrggbb, lower case: what <input type="color"> needs. */
export function longHex(c: string): string {
  const h = c.toLowerCase();
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h;
}

/** Relative luminance (WCAG) of a #rgb / #rrggbb colour, 0 black to 1 white. */
export function luminance(c: string): number {
  const h = longHex(c);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rgb / #rrggbb colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG 2.1 AA for small text: the 11px technology line is small text. */
const SMALL_TEXT = 4.5;
const DARK = { ink: '#0d1117', muted: '#424a53' };
const LIGHT = { ink: '#e6edf3', muted: '#9198a1' };

/**
 * Text on a fill: dark on a light fill, light on a dark one, whichever has
 * the higher contrast, so a pastel card stays readable on the dark theme.
 * The muted grey is used only where it still reads on the fill; on a
 * mid-tone (most kind colours) it falls back to the ink.
 */
export function inkOn(fill: string): { ink: string; muted: string } {
  const { ink, muted } = contrast(DARK.ink, fill) >= contrast(LIGHT.ink, fill) ? DARK : LIGHT;
  return { ink, muted: contrast(muted, fill) >= SMALL_TEXT ? muted : ink };
}

/** CSS custom properties for a box: a card, or (group) a bird's-eye frame. */
export function boxStyle(c: BoxColors, group = false): Record<string, string> {
  const out: Record<string, string> = {};
  const fill = validFill(c.fill), stroke = valid(c.stroke);
  if (group) {
    if (stroke) out['--frame'] = stroke;
    // A frame is a place, not a box: its fill is a wash, so what is inside reads.
    if (fill) out['--group-bg'] = fill === TRANSPARENT ? fill : `${longHex(fill)}2e`;
    return out;
  }
  if (fill) out['--node-fill'] = fill;
  // On a see-through box the text is on the canvas, in the theme's ink.
  if (fill && isSolid(fill)) {
    const { ink, muted } = inkOn(fill);
    out['--node-ink'] = ink;
    out['--node-muted'] = muted;
  }
  if (stroke) out['--node-stroke'] = stroke;
  return out;
}
