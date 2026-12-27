// What the board's lists ask before they act: whether to delete, and where to
// move a folder or board.
import { For, Show, type JSX } from 'solid-js';
import { onDialogKey } from '../../lib/dialogs';

function Dialog(p: { title: string; onCancel: () => void; children: JSX.Element }) {
  let overlay: HTMLDivElement | undefined;
  onDialogKey(() => overlay, (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    p.onCancel();
  });
  return (
    <div class="modal-overlay" ref={overlay} onClick={(e) => e.target === e.currentTarget && p.onCancel()}>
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

export function DeleteDialog(p: {
  name: string;
  /** What goes with it, or `children` to say it. */
  detail?: string;
  children?: JSX.Element;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog title={`Delete “${p.name}”?`} onCancel={p.onCancel}>
      {p.children}
      <p class="small">{p.detail ? `${p.detail} ` : ''}This cannot be undone.</p>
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
