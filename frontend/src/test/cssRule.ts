// For asserting stylesheet rules as written: jsdom lays nothing out, so the
// effect is checked in WebKit and the declaration is pinned here.

/** The declarations of every rule whose selector list is exactly `selector`, merged in source order. */
export function cssRule(css: string, selector: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].trim().replace(/\s+/g, ' ') !== selector) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
    }
  }
  return out;
}
