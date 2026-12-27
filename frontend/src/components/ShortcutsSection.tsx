import { For, Show } from 'solid-js';
import { selectedProject, setEditingShortcut } from '../store';
import { deleteShortcut } from '../lib/projectEdits';
import ShortcutCard from './ShortcutCard';

export default function ShortcutsSection() {
  const proj = () => selectedProject();

  function handleDelete(id: string) {
    const p = proj();
    if (p) void deleteShortcut(p.id, id);
  }

  return (
    <div id="shortcuts-section">
      <div class="shortcuts-header">
        <span class="shortcuts-title">Shortcuts</span>
        <button id="add-shortcut-btn" onClick={() => setEditingShortcut('new')}>
          + New Shortcut
        </button>
      </div>
      <div id="shortcuts-list">
        <Show when={proj()?.shortcuts}>
          <For each={proj()!.shortcuts}>
            {(sc) => (
              <ShortcutCard
                shortcut={sc}
                project={proj()!}
                onDelete={handleDelete}
              />
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}
