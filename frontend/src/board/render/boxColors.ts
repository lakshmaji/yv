// A box's colours: its own, else its level's default on the board, else the
// theme's. Colours are written into inline styles, so only #rgb / #rrggbb
// ever leaves this module — whatever the board file or database held.
import type { Board, BoardElement, BoxColors } from '../../types';
import { HEX_COLOR } from '../model/edits';

const valid = (c: string | undefined) => (c && HEX_COLOR.test(c) ? c : undefined);

/** The colours a box is drawn with; a missing one means the theme's. */
export function boxColors(el: BoardElement, board: Pick<Board, 'levelColors'>): BoxColors {
  const level = board.levelColors?.[el.level];
  const out: BoxColors = {};
  const fill = valid(el.fill) ?? valid(level?.fill);
  const stroke = valid(el.stroke) ?? valid(level?.stroke);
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

/**
 * Text on a fill: dark on a light fill, light on a dark one, whichever has
 * the higher contrast, so a pastel card stays readable on the dark theme.
 */
export function inkOn(fill: string): { ink: string; muted: string } {
  const l = luminance(fill);
  const onDark = (1.05) / (l + 0.05);
  const onLight = (l + 0.05) / 0.05;
  return onLight >= onDark ? { ink: '#0d1117', muted: '#424a53' } : { ink: '#e6edf3', muted: '#9198a1' };
}

/** CSS custom properties for a box: a card, or (group) a bird's-eye frame. */
export function boxStyle(c: BoxColors, group = false): Record<string, string> {
  const out: Record<string, string> = {};
  const fill = valid(c.fill), stroke = valid(c.stroke);
  if (group) {
    if (stroke) out['--frame'] = stroke;
    // A frame is a place, not a box: its fill is a wash, so what is inside reads.
    if (fill) out['--group-bg'] = `${longHex(fill)}2e`;
    return out;
  }
  if (fill) {
    const { ink, muted } = inkOn(fill);
    out['--node-fill'] = fill;
    out['--node-ink'] = ink;
    out['--node-muted'] = muted;
  }
  if (stroke) out['--node-stroke'] = stroke;
  return out;
}
