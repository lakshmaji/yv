import { Show } from 'solid-js';
import type { DiscardGuard } from '../../lib/discardGuard';

/** The question a discard guard asks, in the dialog it guards. */
export default function DiscardConfirm(props: { guard: DiscardGuard; onDiscard: () => void }) {
  return (
    <Show when={props.guard.asking()}>
      <div class="delete-confirm-row" role="alertdialog" aria-label="Discard changes?">
        <span class="delete-confirm-label">Discard your unsaved changes?</span>
        {/* Focused, so Enter keeps the work, and a long form scrolls to it. */}
        <button type="button" class="btn-cancel" ref={(el) => queueMicrotask(() => el.focus())} onClick={props.guard.keepEditing}>
          Keep editing
        </button>
        <button type="button" class="btn-danger" onClick={props.onDiscard}>Discard</button>
      </div>
    </Show>
  );
}
