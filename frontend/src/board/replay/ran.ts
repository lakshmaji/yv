// Which versions of components a run went through, so that past runs can be
// told apart after a version is switched.
import type { BoardElement } from '../../types';
import { ancestorsOf, buildHierarchy } from '../model/hierarchy';
import { shownVersion } from '../model/versions';
import type { Frame } from '../sim/trace';

export interface RanVersion {
  /** The box's name when it ran. */
  name: string;
  version: string;
}

/** The boxes with a version to tell, that the frames pass through or inside. */
export function versionsRan(elements: readonly BoardElement[], frames: readonly Frame[]): RanVersion[] {
  const h = buildHierarchy(elements);
  const passed = new Set<string>();
  for (const f of frames) {
    for (const id of [f.at, f.to]) {
      if (id === undefined || passed.has(id)) continue;
      passed.add(id);
      for (const above of ancestorsOf(h, id)) passed.add(above);
    }
  }
  return elements.flatMap((e) => {
    const version = passed.has(e.id) ? shownVersion(e) : null;
    return version ? [{ name: e.name, version }] : [];
  });
}

/** A run's versions in the little room a list of runs has: two, then a count. */
export function ranLabel(ran: readonly RanVersion[]): string {
  const said = ran.slice(0, 2).map((r) => `${r.name}: ${r.version}`);
  if (ran.length > said.length) said.push(`+${ran.length - said.length} more`);
  return said.join(', ');
}
