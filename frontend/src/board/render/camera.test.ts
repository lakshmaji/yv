import { describe, expect, it } from 'vitest';
import { centerOn, clampZoom, fitClear, fitRect, identity, lerpCamera, MAX_ZOOM, MIN_ZOOM, pan, reveal, screenToWorld, worldToScreen, zoomAt, type Camera } from './camera';

const cam: Camera = { tx: 10, ty: 20, k: 2 };

describe('transforms', () => {
  const points = [{ x: 0, y: 0 }, { x: 5, y: -3 }, { x: 100, y: 250 }];
  it.each(points)('screenToWorld inverts worldToScreen at %o', (p) => {
    const back = screenToWorld(cam, worldToScreen(cam, p));
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
  });
});

describe('reveal', () => {
  // A 400×300 view at 2×: world 0..200 × 0..150 shows.
  const at: Camera = { tx: 0, ty: 0, k: 2 };
  const cases: { name: string; rect: { x: number; y: number; w: number; h: number }; tx: number; ty: number }[] = [
    { name: 'leaves a rect in view alone', rect: { x: 20, y: 20, w: 50, h: 50 }, tx: 0, ty: 0 },
    { name: 'pans left to one off the right', rect: { x: 180, y: 20, w: 50, h: 50 }, tx: -84, ty: 0 },
    { name: 'pans down to one above', rect: { x: 20, y: -30, w: 50, h: 50 }, tx: 0, ty: 84 },
    { name: 'shows the start of one too wide', rect: { x: 100, y: 20, w: 400, h: 50 }, tx: -176, ty: 0 },
  ];
  it.each(cases)('$name', ({ rect, tx, ty }) => {
    expect(reveal(at, rect, { w: 400, h: 300 })).toEqual({ tx, ty, k: 2 });
  });
  it('does nothing before the view has a size', () => {
    expect(reveal(at, { x: 900, y: 900, w: 10, h: 10 }, { w: 0, h: 0 })).toEqual(at);
  });
});

describe('centerOn', () => {
  const panel = { x: 0, y: 0, w: 80, h: 80 };
  const cases: { name: string; rect: { x: number; y: number; w: number; h: number }; camera?: Camera; covers?: typeof panel[]; want: Camera }[] = [
    { name: 'leaves a rect in view alone', rect: { x: 30, y: 30, w: 40, h: 40 }, want: identity },
    { name: 'leaves one beside a panel alone', rect: { x: 100, y: 30, w: 40, h: 40 }, covers: [panel], want: identity },
    { name: 'brings one from under a panel to the middle', rect: { x: 30, y: 30, w: 40, h: 40 }, covers: [panel], want: { k: 1, tx: 50, ty: 50 } },
    { name: 'brings one off the right to the middle', rect: { x: 380, y: 80, w: 40, h: 40 }, want: { k: 1, tx: -300, ty: 0 } },
    { name: 'and one above', rect: { x: 80, y: -120, w: 40, h: 40 }, want: { k: 1, tx: 0, ty: 200 } },
    { name: 'keeps the zoom', rect: { x: 380, y: 80, w: 40, h: 40 }, camera: { k: 2, tx: 0, ty: 0 }, want: { k: 2, tx: -700, ty: -100 } },
  ];
  it.each(cases)('$name', ({ rect, camera, covers, want }) => {
    expect(centerOn(camera ?? identity, rect, { w: 200, h: 200 }, covers)).toEqual(want);
  });
});

describe('fitRect', () => {
  const cases = [
    { name: 'large rect zooms out', rect: { x: 0, y: 0, w: 2000, h: 1000 }, v: { w: 1000, h: 600 } },
    { name: 'small rect is capped', rect: { x: 0, y: 0, w: 10, h: 10 }, v: { w: 1000, h: 600 } },
    { name: 'offset rect', rect: { x: -500, y: 300, w: 400, h: 200 }, v: { w: 800, h: 600 } },
  ];
  it.each(cases)('$name centres the rect', ({ rect, v }) => {
    const c = fitRect(rect, v);
    const mid = worldToScreen(c, { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
    expect(mid.x).toBeCloseTo(v.w / 2);
    expect(mid.y).toBeCloseTo(v.h / 2);
    expect(c.k).toBeLessThanOrEqual(1.25);
    expect(c.k).toBeGreaterThanOrEqual(MIN_ZOOM);
  });
  it('an empty viewport gives identity', () => expect(fitRect({ x: 0, y: 0, w: 1, h: 1 }, { w: 0, h: 0 }).k).toBe(1));
});

describe('fitClear', () => {
  // 300×300 in a 400×400 view fits at 304/300 with its corner at 48,48; in the
  // 400×300 left above a 100-high panel, with 16 to spare, at 268/300 from 66,16.
  const whole = { k: 304 / 300, tx: 48, ty: 48 };
  const above = { k: 268 / 300, tx: 66, ty: 16 };
  const low = [{ x: 0, y: 250, w: 50, h: 50 }];
  const cases: { name: string; boxes: typeof low; corner: { w: number; h: number }; want: Camera }[] = [
    { name: 'a box that would be under the panel is fitted above it', boxes: low, corner: { w: 120, h: 100 }, want: above },
    { name: 'a box beside the panel leaves the fit alone', boxes: [{ x: 250, y: 250, w: 50, h: 50 }], corner: { w: 120, h: 100 }, want: whole },
    { name: 'a box above the panel leaves the fit alone', boxes: [{ x: 0, y: 0, w: 50, h: 50 }], corner: { w: 120, h: 100 }, want: whole },
    { name: 'no panel', boxes: low, corner: { w: 0, h: 0 }, want: whole },
    { name: 'a panel of half the height is not fitted around', boxes: low, corner: { w: 120, h: 200 }, want: whole },
  ];
  it.each(cases)('$name', ({ boxes, corner, want }) => {
    const got = fitClear({ x: 0, y: 0, w: 300, h: 300 }, boxes, { w: 400, h: 400 }, corner);
    expect(got.k).toBeCloseTo(want.k);
    expect(got.tx).toBeCloseTo(want.tx);
    expect(got.ty).toBeCloseTo(want.ty);
  });
});

describe('zoom and pan', () => {
  const zooms = [
    { k: 0.01, want: MIN_ZOOM },
    { k: 99, want: MAX_ZOOM },
    { k: NaN, want: 1 },
    { k: 1.5, want: 1.5 },
  ];
  it.each(zooms)('clampZoom($k) = $want', ({ k, want }) => expect(clampZoom(k)).toBe(want));

  it('zoomAt keeps the point under the cursor fixed', () => {
    const at = { x: 300, y: 200 };
    const before = screenToWorld(cam, at);
    const after = screenToWorld(zoomAt(cam, at, 1.3), at);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('pan moves the translation', () => expect(pan(cam, 5, -5)).toEqual({ tx: 15, ty: 15, k: 2 }));
});

describe('lerpCamera', () => {
  const a: Camera = { tx: 0, ty: 0, k: 1 };
  const b: Camera = { tx: 100, ty: 50, k: 4 };
  const cases = [
    { t: 0, want: a },
    { t: 1, want: b },
    { t: -1, want: a },
    { t: 2, want: b },
  ];
  it.each(cases)('t=$t', ({ t, want }) => {
    const c = lerpCamera(a, b, t);
    expect(c.k).toBeCloseTo(want.k);
    expect(c.tx).toBeCloseTo(want.tx);
  });
  it('zoom moves geometrically: halfway between 1 and 4 is 2', () => expect(lerpCamera(a, b, 0.5).k).toBeCloseTo(2));
});
