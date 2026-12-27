// What the grid and the tree ask before they act: whether to delete, and where
// to move a folder or board.
import { For, Show, type JSX } from 'solid-js';

function Dialog(p: { title: string; onCancel: () => void; children: JSX.Element }) {
  return (
    <div
      class="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && p.onCancel()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        // Handled: the board behind must not take it too, and leave the level.
        e.preventDefault();
        p.onCancel();
      }}
    >
      <div class="modal-box" role="dialog" aria-label={p.title}>
        <div class="modal-title">{p.title}</div>
        {p.children}
      </div>
    </div>
  );
}

/** What deleting a board takes with it. */
export const BOARD_GOES = 'Its boxes, connections, workflows and replay runs go with it.';

/** The safe button takes focus, so Enter or Escape keeps what is there. */
const focused = (el: HTMLElement) => queueMicrotask(() => el.focus());

export function DeleteDialog(p: { name: string; detail: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog title={`Delete “${p.name}”?`} onCancel={p.onCancel}>
      <p class="small">{p.detail} This cannot be undone.</p>
      <div class="modal-footer">
        <button class="btn-cancel" ref={focused} onClick={p.onCancel}>Keep it</button>
        <button class="btn-danger" onClick={p.onConfirm}>Delete</button>
      </div>
    </Dialog>
  );
}

export function MoveDialog(p: {
  name: string;
  destinations: { id: string | null; label: string }[];
  onMove: (folderId: string | null) => void;
  onCancel: () => void;
}) {
  return (
    <Dialog title={`Move “${p.name}” to…`} onCancel={p.onCancel}>
      <Show when={p.destinations.length} fallback={<p class="small">There is no other folder yet.</p>}>
        <ul class="move-list">
          <For each={p.destinations}>
            {(d) => <li><button class="text-btn" onClick={() => p.onMove(d.id)}>{d.label}</button></li>}
          </For>
        </ul>
      </Show>
      <div class="modal-footer">
        <button class="btn-cancel" ref={focused} onClick={p.onCancel}>Cancel</button>
      </div>
    </Dialog>
  );
}
