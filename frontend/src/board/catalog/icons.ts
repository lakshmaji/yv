// Bundled component icons, one file per catalog entry named by its catalog
// id (icons/aws.s3.svg). Shipped unmodified (see icons/NOTICE.md — the AWS
// set is CC BY-ND, so the files are never edited).
//
// Where the files come from is known only to scripts/fetch-board-icons.mjs:
// nothing here, in the catalog or in a saved board names the source library,
// so replacing it is a change to that script alone.
//
// Icons are only ever drawn through <img src>, never inlined as markup: an
// SVG in an <img> cannot run script or load anything, which is what lets the
// same path render a user's own uploaded icon safely.
const urls = import.meta.glob('./icons/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const byId = new Map(
  Object.entries(urls).map(([path, url]) => [path.slice('./icons/'.length, -'.svg'.length), url] as const),
);

/** Icons drawn in dark ink, which vanish on the dark theme without a light plate behind them. */
const PLATED = new Set([
  'generic.kafka', 'generic.traefik',
  'tech.express', 'tech.flask', 'tech.rust', 'tech.nextjs', 'tech.sqlite', 'tech.elixir', 'tech.dotnet', 'tech.solid',
]);

export interface IconRef {
  url: string;
  /** Draw on a light plate: the artwork is dark and must not be recoloured. */
  plate: boolean;
}

export function bundledIcon(catalogId: string | undefined): IconRef | undefined {
  const url = catalogId ? byId.get(catalogId) : undefined;
  return url ? { url, plate: PLATED.has(catalogId!) } : undefined;
}

/** Catalog ids that have a bundled icon. */
export function bundledIconIds(): string[] {
  return [...byId.keys()].sort();
}
