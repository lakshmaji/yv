/**
 * Whether two plain values say the same. A field holding undefined is a field
 * left out. Edit ops keep the objects they do not touch, so all but what an
 * edit changed is settled by ===.
 */
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameData(x, b[i]));
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return [...Object.keys(x), ...Object.keys(y)].every((k) => sameData(x[k], y[k]));
}
