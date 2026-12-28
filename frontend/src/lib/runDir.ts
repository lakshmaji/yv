// Where a command runs. Its own folder wins, then its group's, then the
// project's. Decided by the command alone, never by what is on screen: a
// shortcut runs commands from groups other than the one selected.

import type { CommandConfig, Project } from '../types';

export function runDir(project: Project, cmd: CommandConfig): string {
  const own = cmd.workingDir || (cmd.group && project.groupPaths?.[cmd.group]);
  return own ? inside(project.workingDir, own) : project.workingDir;
}

// A relative folder is inside the project's, as one in a yv.yaml is inside the
// file's. Left as typed it would be inside whatever folder the app was started
// from. ~ and rooted paths are Go's to read as they are.
function inside(base: string, dir: string): string {
  if (!base || /^([~\\/]|[A-Za-z]:)/.test(dir)) return dir;
  return `${base.replace(/[\\/]+$/, '')}/${dir}`;
}
