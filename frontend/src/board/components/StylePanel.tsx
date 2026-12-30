// The floating box panel, Excalidraw style: it appears at the canvas's left
// edge while a box is selected and styles that one box. Stroke and background
// each offer the default (the toolbar's "Use fill colour", or the theme's), a
// row of swatches and a picker for any colour; a background may also be
// transparent. Corners are round or sharp.
import { createMemo, For, Show } from 'solid-js';
import type { BoxColors, Corners } from '../../types';
import { getEntry } from '../catalog/registry';
import { hasChildren } from '../model/hierarchy';
import { TRANSPARENT } from '../model/edits';
import { boxColors, fillsByKind, longHex } from '../render/boxColors';
import { useBoard } from './context';
import { pickerSession } from './pickerSession';
import StyleShell, { choices, Icon } from './StyleShell';

/** Light fills read on both themes; the card's text turns dark on them. */
export const FILLS = [TRANSPARENT, '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#d0bfff', '#1c2a3a'] as const;
export const STROKES = ['#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#e6edf3'] as const;

const CORNERS: { value: Corners; label: string; path: string }[] = [
  { value: 'sharp', label: 'Sharp', path: 'M5 19 V5 H19' },
  { value: 'round', label: 'Round', path: 'M5 19 V13 C5 8 8 5 13 5 H19' },
];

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
  const shown = (): BoxColors => boxColors(el()!, kind(), group(), fillsByKind(s.board()));

  const picker = pickerSession();
  const set = (key: Key, value: string | null, coalesce?: string) => {
    const e = el();
    if (e) s.edit({ type: 'setBoxColors', ids: [e.id], [key]: value }, coalesce);
  };

  const row = (key: Key, label: string, swatches: readonly string[]) => {
    const current = () => el()![key];
    /** What the picker opens on: the colour drawn, or a neutral one where there is none. */
    const picked = () => {
      const c = shown()[key];
      return c && c !== TRANSPARENT ? c : key === 'fill' ? '#161b22' : '#30363d';
    };
    return (
      <div class="style-row">
        <div class="style-label">{label}</div>
        <div class="style-swatches" role="radiogroup" aria-label={label}>
          <button
            class="swatch swatch-default"
            role="radio"
            aria-checked={!current()}
            title={key === 'fill' && fillsByKind(s.board()) && !group() ? "Default: the component's colour" : "Default: the theme's"}
            aria-label={`${label}: default`}
            onClick={() => set(key, null)}
          />
          <For each={swatches}>
            {(c) => (
              <button
                class="swatch"
                classList={{ 'swatch-clear': c === TRANSPARENT }}
                role="radio"
                aria-checked={current()?.toLowerCase() === c}
                aria-label={`${label}: ${c}`}
                title={c}
                style={c === TRANSPARENT ? undefined : { background: c }}
                onClick={() => set(key, c)}
              />
            )}
          </For>
          <span class="swatch-sep" />
          <label class="swatch swatch-custom" title="Any colour" style={{ background: shown()[key] ?? 'transparent' }}>
            <input
              type="color"
              aria-label={`${label}: any colour`}
              value={longHex(picked())}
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
      <StyleShell label="Box style">
        {row('stroke', 'Stroke', STROKES)}
        {row('fill', 'Background', FILLS)}
        {choices('Corners', CORNERS, () => el()!.corners ?? 'round',
          // Round is the default, so it is stored as no choice.
          (v) => s.edit({ type: 'updateElement', id: el()!.id, patch: { corners: v === 'round' ? undefined : v } }),
          (v) => <Icon><path d={CORNERS.find((c) => c.value === v)!.path} /></Icon>)}
        <Show when={el()!.fill || el()!.stroke}>
          <button class="link style-reset" onClick={() => s.edit({ type: 'setBoxColors', ids: [el()!.id], fill: null, stroke: null })}
            title="Back to the default colours">Clear my colours</button>
        </Show>
      </StyleShell>
    </Show>
  );
}
