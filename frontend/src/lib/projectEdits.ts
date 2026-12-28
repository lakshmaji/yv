// Changes to a stored project. The store ignores direct writes (`p.name = x`
// on it does nothing, without a word), so changes go through `produce` here.

import { produce, reconcile } from 'solid-js/store';
import { cmdState, projects, setProjects } from '../store';
import { go } from '../wails';
import { notify } from './notify';
import { runKey } from './runKey';
import type { CommandConfig, Project, Shortcut } from '../types';

/**
 * Applies an edit to one project and saves. A failed save is reported and the
 * project put back, so the screen never shows what the disk does not have.
 */
async function editProject(id: string, edit: (draft: Project) => void): Promise<boolean> {
  const i = projects.findIndex((p) => p.id === id);
  if (i < 0) return false;
  const before: Project = JSON.parse(JSON.stringify(projects[i]));
  setProjects(i, produce(edit));
  const result = await go.SaveProjects(projects as Project[]);
  if (result === 'ok') return true;
  setProjects(i, reconcile(before));
  notify('Save failed: ' + result);
  return false;
}

/** Adds the shortcut, or replaces the one with its id. */
export function saveShortcut(projectId: string, shortcut: Shortcut): Promise<boolean> {
  return editProject(projectId, (p) => {
    const list = p.shortcuts ?? [];
    p.shortcuts = list.some((s) => s.id === shortcut.id)
      ? list.map((s) => (s.id === shortcut.id ? shortcut : s))
      : [...list, shortcut];
  });
}

export function deleteShortcut(projectId: string, shortcutId: string): Promise<boolean> {
  return editProject(projectId, (p) => {
    p.shortcuts = (p.shortcuts ?? []).filter((s) => s.id !== shortcutId);
  });
}

/** The folder a group's commands run in instead of the project's. */
export function setGroupPath(projectId: string, group: string, path: string): Promise<boolean> {
  return editProject(projectId, (p) => {
    p.groupPaths = { ...p.groupPaths, [group]: path };
  });
}

export function setProjectDir(projectId: string, dir: string): Promise<boolean> {
  return editProject(projectId, (p) => {
    p.workingDir = dir;
  });
}

/** Renames a group on the list, on its commands and on its folder. */
export function renameGroup(projectId: string, from: string, to: string): Promise<boolean> {
  return editProject(projectId, (p) => {
    p.groups = (p.groups ?? []).map((g) => (g === from ? to : g));
    for (const c of p.commands) {
      if (c.group === from) c.group = to;
    }
    const path = p.groupPaths?.[from];
    if (p.groupPaths && path !== undefined) {
      delete p.groupPaths[from];
      p.groupPaths[to] = path;
    }
  });
}

/** Removes a group; its commands stay, ungrouped, and its folder is forgotten. */
export function deleteGroup(projectId: string, group: string): Promise<boolean> {
  return editProject(projectId, (p) => {
    p.groups = (p.groups ?? []).filter((g) => g !== group);
    for (const c of p.commands) {
      if (c.group === group) c.group = '';
    }
    if (p.groupPaths) delete p.groupPaths[group];
  });
}

/** Writes the command's new fields onto the one with its id. */
export function saveCommand(projectId: string, command: CommandConfig): Promise<boolean> {
  return editProject(projectId, (p) => {
    const target = p.commands.find((c) => c.id === command.id);
    if (target) Object.assign(target, command);
  });
}

/** Adds the command after the one with id `after`. */
export function insertCommand(projectId: string, after: string, command: CommandConfig): Promise<boolean> {
  return editProject(projectId, (p) => {
    p.commands.splice(p.commands.findIndex((c) => c.id === after) + 1, 0, command);
  });
}

/** Deletes a command, and it from every shortcut; stops it if it is running. */
export async function deleteCommand(projectId: string, commandId: string): Promise<boolean> {
  const saved = await editProject(projectId, (p) => {
    p.commands = p.commands.filter((c) => c.id !== commandId);
    if (p.shortcuts) {
      p.shortcuts = p.shortcuts.map((s) => ({ ...s, commandIds: s.commandIds.filter((c) => c !== commandId) }));
    }
  });
  if (saved) await stopRemoved();
  return saved;
}

/** Deletes a project, its environments and whatever it is running. Nothing is
 *  touched if the project cannot be saved away. */
export async function deleteProject(projectId: string): Promise<boolean> {
  const rest = projects.filter((p) => p.id !== projectId);
  const result = await go.SaveProjects(rest);
  if (result !== 'ok') {
    notify('Save failed: ' + result);
    return false;
  }
  setProjects(rest);
  await stopRemoved();
  const envs = await go.DeleteEnvironments(projectId);
  if (envs !== 'ok') notify('Could not delete its environments: ' + envs);
  return true;
}

/** A command that went away while running has no row left to stop it from, so
 *  it is stopped here. */
export async function stopRemoved(): Promise<void> {
  const known = new Set(projects.flatMap((p) => p.commands.map((c) => runKey(p.id, c.id))));
  const orphans = [...cmdState()].filter(([key, s]) => s.running && !known.has(key));
  await Promise.all(orphans.map(([key]) => go.StopCommand(key)));
}
