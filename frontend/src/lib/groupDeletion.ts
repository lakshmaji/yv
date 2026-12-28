import type { Project } from '../types';

/** What deleting a group would lose, as a question; null when nothing would. */
export function groupDeletionQuestion(p: Project, group: string): string | null {
  const n = p.commands.filter((c) => c.group === group).length;
  const folder = !!p.groupPaths?.[group];
  if (!n && !folder) return null;
  const kept = n === 0 ? '' : n === 1 ? ' Its command stays, ungrouped.' : ` Its ${n} commands stay, ungrouped.`;
  return `Delete “${group}”?${kept}${folder ? ' Its folder is forgotten.' : ''}`;
}
