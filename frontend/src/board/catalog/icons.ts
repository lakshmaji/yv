// Bundled component icons: SVGs from thesvg, shipped unmodified (see
// icons/NOTICE.md — the AWS set is CC BY-ND, so the files are never edited).
//
// Icons are only ever drawn through <img src>, never inlined as markup: an
// SVG in an <img> cannot run script or load anything, which is what lets the
// same path render a user's own uploaded icon safely.
const urls = import.meta.glob('./icons/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const bySlug = new Map(
  Object.entries(urls).map(([path, url]) => [path.slice('./icons/'.length, -'.svg'.length), url] as const),
);

/** Icons drawn in dark ink, which vanish on the dark theme without a light plate behind them. */
const PLATED = new Set(['apache-kafka', 'traefik']);

export interface IconRef {
  url: string;
  /** Draw on a light plate: the artwork is dark and must not be recoloured. */
  plate: boolean;
}

export function bundledIcon(slug: string | undefined): IconRef | undefined {
  const url = slug ? bySlug.get(slug) : undefined;
  return url ? { url, plate: PLATED.has(slug!) } : undefined;
}

export function bundledIconSlugs(): string[] {
  return [...bySlug.keys()].sort();
}
