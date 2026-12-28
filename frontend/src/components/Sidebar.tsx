import { createSignal, For, Show } from 'solid-js';
import type { Project } from '../types';
import {
  projects, setProjects,
  selectedId, setSelectedId,
  setSelectedGroup,
  sidebarCollapsed, setSidebarCollapsed,
  runningCount, projectRunningCount,
  setSettingsProjectId, setSearchQuery, setSpotlightOpen,
  activeView, setActiveView,
  setScanModalOpen, scanHits,
} from '../store';
import { go } from '../wails';
import { uid, folderName } from '../lib/utils';
import { notify } from '../lib/notify';
import { dashboardKeys, withMod } from '../lib/platform';
import { isValidColor } from '../lib/envColors';
import { firstChars } from '../lib/firstChars';
import ResizeHandle from './ResizeHandle';
import { sidebarWidth, setSidebarWidth } from '../store';

interface SidebarProps {
  onResize: () => void;
}

export default function Sidebar(props: SidebarProps) {
  const [showForm, setShowForm] = createSignal(false);
  const [npName, setNpName] = createSignal('');
  const [npDir, setNpDir] = createSignal('');
  const [nameError, setNameError] = createSignal(false);
  const [dirError, setDirError] = createSignal(false);
  let saving = false;

  const hintText = (): string => {
    if (nameError() && dirError()) return 'Enter a project name and choose a folder.';
    if (nameError()) return 'Enter a project name.';
    if (dirError()) return 'Choose a folder for this project.';
    return '';
  };

  function selectProject(id: string): void {
    setSelectedId(id);
    setSelectedGroup('All');
    // Picking a project leaves the dashboard. selectedId is untouched by the
    // dashboard, so switching back restores whatever was showing.
    setActiveView('commands');
  }

  async function handleBrowse(): Promise<void> {
    const path = await go.PickFolder();
    if (!path) return;
    setNpDir(path);
    setDirError(false);
    // Named after its folder, unless a name is typed already.
    if (!npName().trim()) {
      setNpName(folderName(path));
      setNameError(false);
    }
  }

  async function handleCreate(): Promise<void> {
    const name = npName().trim();
    const dir = npDir().trim();
    const missingName = !name;
    const missingDir = !dir;
    setNameError(missingName);
    setDirError(missingDir);
    // A second Enter or click while the save is in flight would add it twice.
    if (missingName || missingDir || saving) return;

    const proj: Project = {
      id: uid(),
      name,
      workingDir: dir,
      commands: [],
      groups: [],
    };
    setProjects([...projects, proj]);

    saving = true;
    const result = await go.SaveProjects(projects as Project[]);
    saving = false;
    if (result !== 'ok') {
      notify('Save failed: ' + result);
      setProjects(projects.filter((p: Project) => p.id !== proj.id));
      return;
    }

    setShowForm(false);
    setNpName('');
    setNpDir('');
    selectProject(proj.id);
  }

  function handleCancel(): void {
    setShowForm(false);
    setNpName('');
    setNpDir('');
    setNameError(false);
    setDirError(false);
  }

  function handleFormKey(e: KeyboardEvent): void {
    // Enter on a button already presses that button.
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      void handleCreate();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
  }

  async function handleExport(): Promise<void> {
    try {
      const path = await go.ExportProjects();
      if (path) notify(`Exported to ${path}`);
    } catch (err) {
      notify('Export failed: ' + err);
    }
  }

  async function handleImport(): Promise<void> {
    try {
      const msg = await go.ImportProjects();
      if (!msg) return;
      setProjects(await go.LoadProjects());
      notify(msg);
    } catch (err) {
      notify('Import failed: ' + err);
    }
  }

  async function handleImportProject(): Promise<void> {
    try {
      const msg = await go.ImportProject();
      if (!msg) return;
      setProjects(await go.LoadProjects());
      notify(msg);
    } catch (err) {
      notify('Import failed: ' + err);
    }
  }

  const headerLabel = (): string => {
    const count = runningCount();
    return count > 0 ? `Projects (${count})` : 'Projects';
  };

  return (
    <nav
      id="sidebar"
      classList={{ collapsed: sidebarCollapsed() }}
    >
      <div id="sidebar-header">
        <span class="sidebar-label">{headerLabel()}</span>
        <button
          class="sidebar-toggle"
          id="sidebar-toggle-btn"
          title={sidebarCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => { setSidebarCollapsed(!sidebarCollapsed()); props.onResize(); }}
        >
          {sidebarCollapsed() ? '›' : '‹'}
        </button>
      </div>

      <button
        id="spotlight-trigger"
        type="button"
        title={`Search commands across all projects (${withMod('K')})`}
        onClick={() => { setSearchQuery(''); setSpotlightOpen(true); }}
      >
        <span class="spotlight-trigger-icon">⌕</span>
        <span class="spotlight-trigger-label">Search</span>
        <kbd class="spotlight-trigger-kbd">{withMod('K')}</kbd>
      </button>

      <button
        id="dashboard-trigger"
        type="button"
        classList={{ active: activeView() === 'dashboard' }}
        title={`Usage metrics across all projects (${dashboardKeys()})`}
        onClick={() => setActiveView('dashboard')}
      >
        <span class="nav-trigger-icon">▤</span>
        <span class="nav-trigger-label">Dashboard</span>
        <kbd class="nav-trigger-kbd">{dashboardKeys()}</kbd>
      </button>

      <button
        id="discovery-trigger"
        type="button"
        classList={{ active: activeView() === 'discovery' }}
        title="A procedurally generated world map"
        onClick={() => setActiveView('discovery')}
      >
        <span class="nav-trigger-icon">◈</span>
        <span class="nav-trigger-label">Discovery</span>
      </button>

      <div id="project-list">
        <For each={projects}>
          {(p: Project) => {
            const rc = (): number => projectRunningCount(p.id);
            const initials = (): string => firstChars(p.name, 2).toUpperCase();

            // Older data was never checked, and these go into style attributes.
            const bg = () => (isValidColor(p.labelBgColor) ? p.labelBgColor : undefined);
            const tx = () => (isValidColor(p.labelTxColor) ? p.labelTxColor : undefined);
            const hasColor = (): boolean => !!(bg() || tx());
            const dotStyle = () => (bg() ? { background: bg() } : {});
            const avatarStyle = () => {
              const s: Record<string, string> = {};
              const [b, t] = [bg(), tx()];
              if (b) { s['background'] = b; s['border-color'] = b; }
              if (t) s['color'] = t;
              return s;
            };
            const nameStyle = () => {
              const s: Record<string, string> = {};
              const [b, t] = [bg(), tx()];
              if (b) s['background'] = b;
              if (t) s['color'] = t;
              return s;
            };

            return (
              <div
                classList={{
                  'project-item': true,
                  active: selectedId() === p.id && activeView() === 'commands',
                  'has-running': rc() > 0,
                }}
                title={p.name}
                onClick={() => selectProject(p.id)}
              >
                <span class="project-avatar" style={avatarStyle()}>{initials()}</span>
                <span class="project-dot" style={dotStyle()} />
                <span
                  class="project-name"
                  classList={{ 'project-name-chip': hasColor() }}
                  style={nameStyle()}
                >
                  {p.name}
                </span>
                <Show when={rc() > 0}>
                  <span class="project-running-count" style={{ display: 'inline-block' }}>
                    {rc()}
                  </span>
                </Show>
                <button
                  class="project-settings-btn"
                  title="Project settings"
                  onClick={(e: MouseEvent) => {
                    e.stopPropagation();
                    setSettingsProjectId(p.id);
                  }}
                >
                  ⚙
                </button>
              </div>
            );
          }}
        </For>
      </div>

      <button
        id="add-project-btn"
        onClick={() => {
          const next = !showForm();
          setShowForm(next);
          if (!next) { setNameError(false); setDirError(false); }
        }}
      >
        + New Project
      </button>

      <Show when={showForm()}>
        <div id="new-project-form" class="visible" onKeyDown={handleFormKey}>
          <input
            ref={(el) => queueMicrotask(() => el.focus())}
            id="np-name"
            placeholder="Project name"
            classList={{ 'input-error': nameError() }}
            value={npName()}
            onInput={(e: InputEvent) => { setNpName((e.target as HTMLInputElement).value); setNameError(false); }}
          />
          <div class="form-row">
            <input
              id="np-dir"
              placeholder="Folder path"
              style={{ flex: '1' }}
              classList={{ 'input-error': dirError() }}
              value={npDir()}
              onInput={(e: InputEvent) => { setNpDir((e.target as HTMLInputElement).value); setDirError(false); }}
            />
            <button class="pick-btn" id="np-pick" onClick={handleBrowse}>
              Browse
            </button>
          </div>
          <Show when={nameError() || dirError()}>
            <div class="np-form-hint">{hintText()}</div>
          </Show>
          <div class="form-actions">
            <button class="btn-primary" id="np-save" onClick={handleCreate}>
              Create
            </button>
            <button class="btn-cancel" id="np-cancel" onClick={handleCancel}>
              Cancel
            </button>
          </div>
        </div>
      </Show>

      <button
        id="btn-import-project"
        title="Import a single project from a yv.yaml file"
        onClick={handleImportProject}
      >
        ↓ Import Project
      </button>

      {/* The badge is how a scan reaches the user when the dialog held back —
          it opens itself only when nothing else is in the way. */}
      <button
        id="btn-scan"
        title="Find yv.yaml files in your code folders"
        onClick={() => setScanModalOpen(true)}
      >
        ⌕ Scan folder
        <Show when={scanHits().length}>
          <span class="scan-pending-count">{scanHits().length}</span>
        </Show>
      </button>

      <div id="data-actions">
        <button
          id="btn-export"
          title="Export all projects as YAML"
          onClick={handleExport}
        >
          ↑ Export
        </button>
        <button
          id="btn-import"
          title="Import projects from a yv.yaml file"
          onClick={handleImport}
        >
          ↓ Import
        </button>
      </div>
      <ResizeHandle
        id="rh-sidebar"
        getWidth={sidebarWidth}
        setWidth={setSidebarWidth}
        onResize={props.onResize}
      />
    </nav>
  );
}
