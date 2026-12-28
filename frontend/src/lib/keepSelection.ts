import { createEffect } from 'solid-js';
import { projects, selectedProject, setSelectedGroup, setSelectedId } from '../store';

/** Selects a project whenever there is one and none is showing: at start, after
 *  an import into an empty list, or once the selected one is gone. */
export function keepAProjectSelected(): void {
  createEffect(() => {
    if (selectedProject() || !projects.length) return;
    setSelectedId(projects[0].id);
    setSelectedGroup('All');
  });
}
