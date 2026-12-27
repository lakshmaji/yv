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
import { fit, refitOnWidth } from '../lib/fitHeight';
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
  let commandRef: HTMLTextAreaElement | undefined;
  let addRef: HTMLButtonElement | undefined;
  // The boxes keep their text until the save is back: a second Enter in that
  // time would add the command again.
  let adding = false;

  async function handleAddCommand(e: Event) {
    e.preventDefault();
    const p = proj();
    if (!p) return;
    const label = labelRef!.value.trim();
    const group = groupRef!.value.trim();
    const command = commandRef!.value.trim();
    if (!label || !command || adding) return;

    const newCmd = { id: uid(), label, command, group, workingDir: '' };
    const projIdx = projects.findIndex(pr => pr.id === p.id);
    setProjects(projIdx, 'commands', (cmds: any[]) => [...cmds, newCmd]);
    adding = true;
    const result = await go.SaveProjects(projects as any);
    adding = false;
    if (result !== 'ok') {
      notify('Save failed: ' + result);
      setProjects(projIdx, 'commands', (cmds: any[]) => cmds.filter((c: any) => c.id !== newCmd.id));
      return;
    }
    labelRef!.value = '';
    commandRef!.value = '';
    fit(commandRef!);
  }

  // Enter adds, as in the other boxes of the form; Shift+Enter starts a line.
  function addOnEnter(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    // The button, so that the form checks its fields first.
    addRef!.click();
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
          {/* A textarea: a one-line box joins a pasted script into one line. */}
          <textarea
            ref={(el) => { commandRef = el; refitOnWidth(el); }}
            id="add-cmd-command"
            rows={1}
            placeholder="shell command…"
            title="Shift+Enter starts a new line"
            spellcheck={false}
            required
            onKeyDown={addOnEnter}
            onInput={(e) => fit(e.currentTarget)}
          />
          <button ref={addRef} id="add-cmd-submit" type="submit">+ Add Command</button>
        </form>
      </Show>
    </main>
  );
}
