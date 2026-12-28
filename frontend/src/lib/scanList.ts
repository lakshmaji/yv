import { runDir } from './runDir';
import type { CommandConfig, ScanHit } from '../types';

/** A row can be imported only if the file actually parsed. */
export function usable(hit: ScanHit): boolean {
  return !hit.error;
}

/**
 * Whether a hit belongs in the main list — it is new, it has changed since it
 * was last reviewed, or it is broken and its author should know.
 *
 * A file byte-identical to the one already imported is not a decision:
 * re-importing it does nothing. Listing those beside rows that do need
 * answering is what made a finished import look like it had failed, so they go
 * into a collapsed section instead of the list.
 */
export function needsDecision(hit: ScanHit): boolean {
  return !hit.unchanged;
}

/** New before changed, broken last. */
export function ordered(hits: ScanHit[]): ScanHit[] {
  const rank = (h: ScanHit) => (h.error ? 2 : h.exists ? 1 : 0);
  return [...hits].sort((a, b) => rank(a) - rank(b));
}

/**
 * Which rows arrive ticked: importable, genuinely new, and not already
 * reviewed.
 *
 * A replacement is deliberately left unticked. A scan of eighteen repositories
 * must not present eighteen pre-armed overwrites — adding a project the user
 * has never seen is additive, replacing one they have been editing is not.
 */
export function defaultSelection(hits: ScanHit[]): Set<string> {
  return onePerProject(hits.filter((h) => !h.exists && !h.unchanged));
}

// Importing replaces by project id, so of two files with one id (two clones of
// a repo, or its worktrees) only one can be imported.

/** The importable rows, the first file of each project only. */
export function onePerProject(hits: ScanHit[]): Set<string> {
  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const h of hits) {
    if (!usable(h) || ids.has(h.project.id)) continue;
    ids.add(h.project.id);
    paths.add(h.path);
  }
  return paths;
}

/** The other importable files that define the same project as `hit`. */
export function sameProject(hit: ScanHit, hits: ScanHit[]): ScanHit[] {
  if (!usable(hit)) return [];
  return hits.filter((h) => h.path !== hit.path && usable(h) && h.project.id === hit.project.id);
}

/** Ticks or unticks a row; ticking it unticks its project's other files. */
export function toggled(selected: ReadonlySet<string>, hit: ScanHit, hits: ScanHit[]): Set<string> {
  const next = new Set(selected);
  if (next.delete(hit.path)) return next;
  for (const other of sameProject(hit, hits)) next.delete(other.path);
  return next.add(hit.path);
}

/**
 * Where a command would run when that is not the folder holding its file, which
 * its command text does not show; null when it runs there. `outside` marks one
 * that is not inside that folder either. Go has cleaned the paths of any `..`.
 */
export function runsElsewhere(hit: ScanHit, cmd: CommandConfig): { dir: string; outside: boolean } | null {
  const bare = (path: string) => path.replace(/(.)[\\/]+$/, '$1');
  const home = bare(hit.dir);
  const dir = bare(runDir(hit.project, cmd) || home);
  if (dir === home) return null;
  return { dir, outside: !(dir.startsWith(home) && /[\\/]/.test(dir[home.length])) };
}
