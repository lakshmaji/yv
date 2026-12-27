import { Show } from 'solid-js';
import { dismissNotice, notice } from '../lib/notify';

/** The app's message dialog, above every other. */
export default function Notice() {
  return (
    <Show when={notice()}>
      <div class="modal-overlay notice-overlay">
        <div class="modal-box notice-box" role="alertdialog" aria-label="Message">
          <div class="notice-text">{notice()}</div>
          <div class="modal-footer">
            {/* Focused, so Enter dismisses it. */}
            <button class="btn-primary" type="button" ref={(el) => queueMicrotask(() => el.focus())} onClick={dismissNotice}>
              OK
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
