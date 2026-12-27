import { Show, For } from 'solid-js';
import {
  projects, setProjects, selectedProject, selectedGroup,
  filteredCommands,
} from '../store';
import { go } from '../wails';
import { uid } from '../lib/utils';
import { setGroupPath } from '../lib/projectEdits';
import { notify } from '../lib/notify';
import { trackListHeight } from '../lib/listHeight';
import CommandRow from './CommandRow';
import ShortcutsSection from './ShortcutsSection';
import EnvSelector from './EnvSelector';

export default function MainPanel() {
  const proj = () => selectedProject();
  const isAllGroups = () => selectedGroup() === 'All';

  const displayPath = () => {
    const p = proj();
    if (!p) return '';
    if (!isAllGroups() && p.groupPaths?.[selectedGroup()]) {
      return p.groupPaths[selectedGroup()];
    }
    return p.workingDir;
  };

  const emptyHint = () => {
    if (filteredCommands().length) return '';
    return isAllGroups() ? 'No commands yet. Add one below.' : `No commands in ${selectedGroup()} yet. Add one below.`;
  };

  async function handleChangePath() {
    const p = proj();
    if (!p) return;
    const group = selectedGroup();
    const path = await go.PickFolder();
    if (path) await setGroupPath(p.id, group, path);
  }

  let labelRef: HTMLInputElement | undefined;
  let groupRef: HTMLInputElement | undefined;
  let commandRef: HTMLInputElement | undefined;

  async function handleAddCommand(e: Event) {
    e.preventDefault();
    const p = proj();
    if (!p) return;
    const label = labelRef!.value.trim();
    const group = groupRef!.value.trim();
    const command = commandRef!.value.trim();
    if (!label || !command) return;

    const newCmd = { id: uid(), label, command, group, workingDir: '' };
    const projIdx = projects.findIndex(pr => pr.id === p.id);
    setProjects(projIdx, 'commands', (cmds: any[]) => [...cmds, newCmd]);
    const result = await go.SaveProjects(projects as any);
    if (result !== 'ok') {
      notify('Save failed: ' + result);
      setProjects(projIdx, 'commands', (cmds: any[]) => cmds.filter((c: any) => c.id !== newCmd.id));
      return;
    }
    labelRef!.value = '';
    commandRef!.value = '';
  }

  return (
    <main id="main">
      <Show
        when={proj()}
        fallback={
          <div id="no-project">
            {projects.length
              ? 'Select a project'
              : 'No projects yet: create one with + New Project, or scan a folder for yv.yaml files.'}
          </div>
        }
      >
        <div id="project-header">
          <span id="project-title">{proj()!.name}</span>
          <span id="project-path">{displayPath()}</span>
          <Show when={!isAllGroups()}>
            <button id="change-path-btn" type="button" onClick={handleChangePath}>
              Change Path
            </button>
          </Show>
          <EnvSelector />
        </div>

        <ShortcutsSection />

        <div id="commands-list" ref={trackListHeight}>
          <Show when={emptyHint()}>
            <p class="commands-empty">{emptyHint()}</p>
          </Show>
          <For each={filteredCommands()}>
            {(cmd) => <CommandRow cmd={cmd} />}
          </For>
        </div>

        <form id="add-cmd-form" autocomplete="off" onSubmit={handleAddCommand}>
          <input ref={labelRef} id="add-cmd-label" placeholder="Label" required />
          <input
            ref={groupRef}
            id="add-cmd-group"
            placeholder="Group"
            value={isAllGroups() ? '' : selectedGroup()}
          />
          <input ref={commandRef} id="add-cmd-command" placeholder="shell command…" required />
          <button id="add-cmd-submit" type="submit">+ Add Command</button>
        </form>
      </Show>
    </main>
  );
}
