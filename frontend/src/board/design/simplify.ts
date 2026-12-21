// Ramer–Douglas–Peucker over flat x,y pairs. A pointer reports a point every
// few milliseconds; most of them add nothing a viewer can see, and a stroke
// is stored and redrawn on every render, so they are dropped at the end of a
// stroke. epsilon is in design units.
export function simplify(points: readonly number[], epsilon = 0.4): number[] {
  const n = points.length / 2;
  if (n <= 2) return [...points];
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = points[a * 2], ay = points[a * 2 + 1];
    const bx = points[b * 2], by = points[b * 2 + 1];
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    let far = -1, farD = epsilon;
    for (let i = a + 1; i < b; i++) {
      const px = points[i * 2], py = points[i * 2 + 1];
      const d = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
      if (d > farD) { far = i; farD = d; }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i * 2], points[i * 2 + 1]);
  return out;
}
