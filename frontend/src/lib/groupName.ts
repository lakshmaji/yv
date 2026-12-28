import type { Project } from '../types';

/** Why a project cannot have a new group called `name`; '' when it can. */
export function groupNameError(p: Pick<Project, 'groups' | 'commands'>, name: string): string {
  if (!name) return 'Enter a group name.';
  // "All" is the list of every command, not a group of its own.
  if (name === 'All') return '"All" already lists every command.';
  if ((p.groups ?? []).includes(name) || p.commands.some((c) => c.group === name)) return `A group named "${name}" already exists.`;
  return '';
}
