import { createSignal, For, Show } from 'solid-js';
import type { Project } from '../types';
import {
  projects, setProjects,
  selectedGroup, setSelectedGroup,
  visibleGroups,
  selectedProject,
} from '../store';
import { go } from '../wails';
import { deleteGroup, renameGroup } from '../lib/projectEdits';
import { groupNameError } from '../lib/groupName';
import RenameField from './RenameField';
import { groupDeletionQuestion } from '../lib/groupDeletion';
import InlineConfirm from './InlineConfirm';
import { notify } from '../lib/notify';
import { firstChars } from '../lib/firstChars';
import ResizeHandle from './ResizeHandle';
import { groupsWidth, setGroupsWidth, groupsCollapsed, setGroupsCollapsed } from '../store';

interface GroupsPanelProps {
  onResize: () => void;
}

export default function GroupsPanel(props: GroupsPanelProps) {
  const [showForm, setShowForm] = createSignal(false);
  const [groupName, setGroupName] = createSignal('');
  const [nameError, setNameError] = createSignal('');

  const allGroups = (): string[] => ['All', ...visibleGroups()];

  // The group ✕ was pressed on, kept with its project: the question must not
  // move to a group of the same name in another one.
  const [deleting, setDeleting] = createSignal<{ project: string; group: string } | null>(null);
  const asking = () => {
    const d = deleting();
    const proj = selectedProject();
    if (!d || !proj || proj.id !== d.project) return null;
    const question = groupDeletionQuestion(proj, d.group);
    return question ? { group: d.group, question } : null;
  };

  async function addGroup(name: string): Promise<boolean> {
    const proj = selectedProject();
    if (!proj) return false;
    if ((proj.groups || []).includes(name)) return false;
    const projIdx = projects.findIndex(p => p.id === proj.id);
    setProjects(projIdx, 'groups', (groups: string[]) => [...(groups || []), name]);
    const result = await go.SaveProjects(projects as Project[]);
    if (result !== 'ok') {
      notify('Save failed: ' + result);
      setProjects(projIdx, 'groups', (groups: string[]) => groups.filter(g => g !== name));
      return false;
    }
    return true;
  }

  // Kept with its project too: a name can be a group in another.
  const [renaming, setRenaming] = createSignal<{ project: string; group: string } | null>(null);
  const isRenaming = (g: string) => renaming()?.project === selectedProject()?.id && renaming()?.group === g;
  function startRename(group: string): void {
    const proj = selectedProject();
    if (proj && group !== 'All' && !groupsCollapsed()) setRenaming({ project: proj.id, group });
  }

  async function handleRename(from: string, to: string | null): Promise<void> {
    const proj = selectedProject();
    setRenaming(null);
    if (!proj || !to) return;
    const problem = groupNameError(proj, to);
    if (problem) return notify(problem);
    // Asked before the edit: with the old name gone it is no longer selected.
    const shown = selectedGroup() === from;
    if ((await renameGroup(proj.id, from, to)) && shown) setSelectedGroup(to);
  }

  async function handleDeleteGroup(name: string): Promise<void> {
    const proj = selectedProject();
    if (!proj) return;
    setDeleting(null);
    // Chosen All, or the view would jump to a later group of the same name.
    const shown = selectedGroup() === name;
    if ((await deleteGroup(proj.id, name)) && shown) setSelectedGroup('All');
  }

  // Only a group with commands or a folder of its own has anything to lose.
  function askDeleteGroup(name: string): void {
    const proj = selectedProject();
    if (!proj) return;
    if (groupDeletionQuestion(proj, name)) setDeleting({ project: proj.id, group: name });
    else void handleDeleteGroup(name);
  }

  async function handleAddGroup(): Promise<void> {
    const name = groupName().trim();
    const proj = selectedProject();
    if (!proj) return;
    const problem = groupNameError(proj, name);
    if (problem) {
      setNameError(problem);
      return;
    }
    const ok = await addGroup(name);
    if (!ok) return;
    setShowForm(false);
    setGroupName('');
    setNameError('');
  }

  function handleCancel(): void {
    setShowForm(false);
    setGroupName('');
    setNameError('');
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      handleAddGroup();
    } else if (e.key === 'Escape') {
      // Handled: it must not also restore a terminal or answer a device's prompt.
      e.preventDefault();
      handleCancel();
    }
  }

  return (
    <nav id="groups-panel" classList={{ collapsed: groupsCollapsed() }}>
      <div id="groups-header">
        <span class="groups-label">Groups</span>
        <button
          class="sidebar-toggle"
          title={groupsCollapsed() ? 'Expand groups' : 'Collapse groups'}
          onClick={() => { setGroupsCollapsed(!groupsCollapsed()); props.onResize(); }}
        >
          {groupsCollapsed() ? '›' : '‹'}
        </button>
      </div>
      <div id="groups-list">
        <For each={allGroups()}>
          {(g: string) => (
            <div
              classList={{
                'group-item': true,
                active: g === selectedGroup(),
              }}
              title={g}
              onClick={() => setSelectedGroup(g)}
              onDblClick={() => startRename(g)}
            >
              <span class="group-avatar">{firstChars(g, 2).toUpperCase()}</span>
              <span class="group-dot" />
              <Show when={isRenaming(g)} fallback={<span class="group-name">{g}</span>}>
                <RenameField class="group-rename-input" name={g} label="New group name" onDone={(to) => void handleRename(g, to)} />
              </Show>
              <Show when={g !== 'All' && !isRenaming(g)}>
                <button
                  class="group-rename-btn"
                  title={`Rename group "${g}"`}
                  onClick={(e) => { e.stopPropagation(); startRename(g); }}
                >✎</button>
                <button
                  class="group-delete-btn"
                  title={`Delete group "${g}"`}
                  onClick={e => { e.stopPropagation(); askDeleteGroup(g); }}
                >✕</button>
              </Show>
            </div>
          )}
        </For>
      </div>

      <Show when={asking()}>
        {(a) => (
          <InlineConfirm
            label={`Delete group ${a().group}?`}
            question={a().question}
            keep="Keep"
            action="Delete"
            onKeep={() => setDeleting(null)}
            onAction={() => void handleDeleteGroup(a().group)}
          />
        )}
      </Show>

      <button
        id="add-group-btn"
        onClick={() => {
          const next = !showForm();
          setShowForm(next);
          if (!next) setNameError('');
        }}
      >
        + Add Group
      </button>

      <Show when={showForm()}>
        <div id="add-group-form" class="visible">
          <input
            id="ag-name"
            ref={(el) => queueMicrotask(() => el.focus())}
            placeholder="Group name"
            classList={{ 'input-error': !!nameError() }}
            value={groupName()}
            onInput={(e: InputEvent) => { setGroupName((e.target as HTMLInputElement).value); setNameError(''); }}
            onKeyDown={handleKeyDown}
          />
          <Show when={nameError()}>
            <div class="np-form-hint">{nameError()}</div>
          </Show>
          <div class="form-actions">
            <button class="btn-primary" id="ag-save" onClick={handleAddGroup}>
              Add
            </button>
            <button class="btn-cancel" id="ag-cancel" onClick={handleCancel}>
              Cancel
            </button>
          </div>
        </div>
      </Show>
      <ResizeHandle
        id="rh-groups"
        getWidth={groupsWidth}
        setWidth={setGroupsWidth}
        onResize={props.onResize}
      />
    </nav>
  );
}
