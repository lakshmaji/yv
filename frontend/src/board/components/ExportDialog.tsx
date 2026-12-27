// Shown before exporting a board that uses the user's own components. Their
// images live in yv's folder on this computer, not in the board file, so the
// person who opens the file sees plain boxes where those icons were. Saying
// so before the file leaves is the point: finding out from a colleague is
// worse. Uploading the images somewhere a recipient can reach is future work.
import { For, onCleanup, onMount } from 'solid-js';

export default function ExportDialog(p: {
  components: { id: string; label: string }[];
  onExport: () => void;
  onCancel: () => void;
}) {
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      // Not one a dialog over this one has taken.
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        p.onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    onCleanup(() => window.removeEventListener('keydown', onKey));
  });

  return (
    <div
      class="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) p.onCancel();
      }}
    >
      <div class="modal-box export-warning" role="dialog" aria-label="Export with your own components">
        <div class="modal-title">This board uses your own components</div>
        <p>Their images are stored on this computer only and are not part of the exported file:</p>
        <ul>
          <For each={p.components}>{(c) => <li>{c.label}</li>}</For>
        </ul>
        <p>
          Anyone who opens the file sees those as plain boxes with a text badge. Their names, connections and behaviour
          are in the file and replay the same way.
        </p>
        <p class="muted small">Images can't travel with a board yet.</p>
        <div class="modal-footer">
          <button class="btn-cancel" onClick={p.onCancel}>Cancel</button>
          <button class="btn-primary" onClick={p.onExport}>Export anyway</button>
        </div>
      </div>
    </div>
  );
}
