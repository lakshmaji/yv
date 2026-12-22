// The floating colour panel, Excalidraw style: it appears at the canvas's
// left edge while a box is selected and colours that one box. Stroke and
// background each offer a row of swatches, the default (the toolbar's
// "Use fill colour", or the theme's) and a picker for any colour. Icon
// style takes no fill, so there it offers only the stroke.
import { createMemo, For, Show } from 'solid-js';
import type { BoxColors } from '../../types';
import { getEntry } from '../catalog/registry';
import { hasChildren } from '../model/hierarchy';
import { boxColors, longHex } from '../render/boxColors';
import { useBoard } from './context';
import { pickerSession } from './pickerSession';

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
  const shown = (): BoxColors => boxColors(el()!, kind(), group(), !!s.board()?.fillComponents);

  const picker = pickerSession();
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
            title={key === 'fill' && s.board()?.fillComponents && !group() ? "Default: the component's colour" : "Default: the theme's"}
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
              // One undo step for one use of the picker, however long it is dragged.
              onInput={(e) => set(key, e.currentTarget.value, picker.key(`color:${key}:${el()?.id}`))}
              onChange={picker.end}
              onClick={picker.end}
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
        {row('stroke', 'Stroke', STROKES)}
        {/* Icons take no fill, so in icon style there is no background to pick. */}
        <Show when={s.board()?.nodeStyle !== 'icon'} fallback={<div class="style-note">Icons are never filled.</div>}>
          {row('fill', 'Background', FILLS)}
        </Show>
        <Show when={el()!.fill || el()!.stroke}>
          <button class="link style-reset" onClick={() => s.edit({ type: 'setBoxColors', ids: [el()!.id], fill: null, stroke: null })}
            title="Back to the default colours">Clear my colours</button>
        </Show>
      </div>
    </Show>
  );
}
