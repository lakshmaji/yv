// From screen pixels to design units. The canvas is drawn at whatever size
// the window allows; a design is always SIZE × SIZE.
import { SIZE } from './doc';

export function toDesign(r: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number) {
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    x: round(((clientX - r.left) * SIZE) / (r.width || 1)),
    y: round(((clientY - r.top) * SIZE) / (r.height || 1)),
  };
}
