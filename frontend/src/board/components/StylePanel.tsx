// The floating colour panel, Excalidraw style: it appears at the canvas's
// left edge while a box is selected. "Use fill colour" fills a component
// with its own colour (its badge's); a box with children is never filled, so
// the box does not offer it. Stroke and background each offer a row of
// swatches, the theme's default and a picker for any colour.
import { createMemo, For, Show } from 'solid-js';
import type { BoxColors } from '../../types';
import { getEntry } from '../catalog/registry';
import { hasChildren } from '../model/hierarchy';
import { boxColors, longHex } from '../render/boxColors';
import { useBoard } from './context';

/** Light fills read on both themes; the card's text turns dark on them. */
export const FILLS = ['#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#d0bfff', '#1c2a3a'] as const;
export const STROKES = ['#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#e6edf3'] as const;

type Key = keyof BoxColors;

export default function StylePanel() {
  const s = useBoard();
  const el = createMemo(() => {
    const sel = s.selection();
    return sel?.kind === 'element' ? s.hierarchy().byId.get(sel.id) ?? null : null;
  });
  const group = () => hasChildren(s.hierarchy(), el()!.id);
  const kind = () => getEntry(el()!.catalogId)?.kind;
  /** What is drawn now: its own colour, or its component's when filled. */
  const shown = (): BoxColors => boxColors(el()!, kind(), group());

  const set = (key: Key, value: string | null, coalesce?: string) => {
    const e = el();
    if (e) s.edit({ type: 'setBoxColors', ids: [e.id], [key]: value }, coalesce);
  };

  const row = (key: Key, label: string, swatches: readonly string[]) => {
    const current = () => el()![key];
    return (
      <div class="style-row">
        <div class="style-label">{label}</div>
        <div class="style-swatches" role="radiogroup" aria-label={label}>
          <button
            class="swatch swatch-default"
            role="radio"
            aria-checked={!current()}
            title={key === 'fill' && el()!.filled && !group() ? "Default: the component's colour" : "Default: the theme's"}
            aria-label={`${label}: default`}
            onClick={() => set(key, null)}
          />
          <For each={swatches}>
            {(c) => (
              <button
                class="swatch"
                role="radio"
                aria-checked={current()?.toLowerCase() === c}
                aria-label={`${label}: ${c}`}
                title={c}
                style={{ background: c }}
                onClick={() => set(key, c)}
              />
            )}
          </For>
          <span class="swatch-sep" />
          <label class="swatch swatch-custom" title="Any colour" style={{ background: shown()[key] ?? 'transparent' }}>
            <input
              type="color"
              aria-label={`${label}: any colour`}
              value={longHex(shown()[key] ?? (key === 'fill' ? '#161b22' : '#30363d'))}
              // One undo step for the whole time the picker is dragged.
              onInput={(e) => set(key, e.currentTarget.value, `color:${key}:${el()?.id}`)}
            />
          </label>
        </div>
      </div>
    );
  };

  return (
    <Show when={el()}>
      <div
        class="style-panel"
        role="dialog"
        aria-label="Box colours"
        // Its own surface: a press here must not pan or deselect.
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <Show when={!group()}>
          <label class="style-check" title="Fill this box with its component's colour">
            <input
              type="checkbox"
              checked={!!el()!.filled}
              onChange={(e) => s.edit({ type: 'setBoxColors', ids: [el()!.id], filled: e.currentTarget.checked })}
            />
            Use fill colour
          </label>
        </Show>
        {row('stroke', 'Stroke', STROKES)}
        {row('fill', 'Background', FILLS)}
        <Show when={el()!.fill || el()!.stroke}>
          <button class="link style-reset" onClick={() => s.edit({ type: 'setBoxColors', ids: [el()!.id], fill: null, stroke: null })}
            title="Back to the theme's colours, or the component's when filled">Clear my colours</button>
        </Show>
      </div>
    </Show>
  );
}
