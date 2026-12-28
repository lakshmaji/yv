import { createSignal, Show, type JSX } from 'solid-js';

// Folding one folds them all, for the session: on a small canvas the panel
// hides part of the diagram, often the box being styled.
const [folded, setFolded] = createSignal(false);

/** The floating style panels' frame, at the canvas's left edge. */
export default function StyleShell(p: { label: string; children: JSX.Element }) {
  return (
    <div
      class="style-panel"
      classList={{ folded: folded() }}
      role="dialog"
      aria-label={p.label}
      // Its own surface: a press here must not pan or deselect.
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <button class="style-fold" aria-expanded={!folded()} onClick={() => setFolded(!folded())}>
        Style {folded() ? '▸' : '▾'}
      </button>
      <Show when={!folded()}>{p.children}</Show>
    </div>
  );
}
