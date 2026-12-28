// The user's drawn designs, as thumbnails. Open one to redraw it; every
// component that uses it redraws too, because components refer to a design
// by id rather than holding a copy.
import { createSignal, For, Show } from 'solid-js';
import type { Design } from '../design/doc';
import { designDataUrl } from '../design/svg';
import { useBoard } from './context';
import DesignEditor from './DesignEditor';
import { DeleteDialog } from './ProjectDialogs';

// Module-level, like the palette's groups: folding it away survives switching boards.
const [open, setOpen] = createSignal(true);

export default function DesignsPanel() {
  const s = useBoard();
  const [editing, setEditing] = createSignal<Design | null>(null);
  const [deleting, setDeleting] = createSignal<Design | null>(null);

  return (
    <section class="designs" aria-label="Designs">
      <header class="panel-head">
        <button class="palette-provider" aria-expanded={open()} onClick={() => setOpen(!open())}>
          <span class="palette-caret">{open() ? '▾' : '▸'}</span>
          Designs
          <span class="palette-count">{s.designs().length}</span>
        </button>
      </header>
      <Show when={open()}>
        <button class="text-btn palette-new" onClick={() => setEditing(s.draftDesign())}>+ New design</button>
        <Show when={s.designs().length} fallback={<p class="muted small designs-empty">Draw a logo or an icon, then use it as a component's picture.</p>}>
          <ul class="designs-grid">
            <For each={s.designs()}>
              {(d) => (
                <li>
                  <button class="design-tile" title={`Edit ${d.name}`} onClick={() => setEditing(d)}>
                    <img src={designDataUrl(d.doc)} alt="" />
                    <span class="design-name">{d.name}</span>
                  </button>
                  <button class="icon-btn design-delete" aria-label={`Delete ${d.name}`} title="Delete" onClick={() => setDeleting(d)}>✕</button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Show>

      <Show when={deleting()} keyed>
        {(d) => (
          <DeleteDialog
            name={d.name}
            onConfirm={() => void s.deleteDesign(d.id).then(() => setDeleting(null))}
            onCancel={() => setDeleting(null)}
          >
            <Show when={s.designUsers(d.id).length} fallback={<p class="small">No component uses it.</p>}>
              <p class="small">These components use it and will show their badge instead:</p>
              <ul class="small">
                <For each={s.designUsers(d.id)}>{(c) => <li>{c.label}</li>}</For>
              </ul>
            </Show>
          </DeleteDialog>
        )}
      </Show>

      <Show when={editing()} keyed>
        {(d) => <DesignEditor design={d} onClose={() => setEditing(null)} />}
      </Show>
    </section>
  );
}
