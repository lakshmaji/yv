// Where a command runs. Its own folder wins, then its group's, then the
// project's. Decided by the command alone, never by what is on screen: a
// shortcut runs commands from groups other than the one selected.

import type { CommandConfig, Project } from '../types';

export function runDir(project: Project, cmd: CommandConfig): string {
  return cmd.workingDir || (cmd.group && project.groupPaths?.[cmd.group]) || project.workingDir;
}
