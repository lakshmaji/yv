import { setProjects } from '../store';
import { go } from '../wails';
import { notify } from './notify';

/** Reads the stored projects at start. A file Go cannot read loads nothing and
 *  says why: nothing is saved over it until it is fixed. */
export async function loadStoredProjects(): Promise<void> {
  try {
    setProjects(await go.LoadProjects());
  } catch (err) {
    setProjects([]);
    notify('Could not load your projects: ' + err);
  }
}
