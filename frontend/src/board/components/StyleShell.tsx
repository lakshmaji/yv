import { createSignal, For, Show, type JSX } from 'solid-js';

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

/** A small line drawing for a button; stroke follows the text colour. */
export const Icon = (p: { children: JSX.Element }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {p.children}
  </svg>
);

/** A row of radio buttons, one per choice; the drawn value is the one checked. */
export function choices<T extends string>(label: string, items: readonly { value: T; label: string }[], current: () => T,
  pick: (v: T) => void, icon: (v: T) => JSX.Element) {
  return (
    <div class="style-row">
      <div class="style-label">{label}</div>
      <div class="style-choices" role="radiogroup" aria-label={label}>
        <For each={items}>
          {(it) => (
            <button class="choice" role="radio" aria-checked={current() === it.value} aria-label={`${label}: ${it.label}`}
              title={it.label} onClick={() => pick(it.value)}>
              {icon(it.value)}
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
