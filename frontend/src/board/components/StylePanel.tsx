// The floating colour panel, Excalidraw style: it appears at the canvas's
// left edge while a box is selected. Stroke and background each offer a row
// of swatches, the theme's default and a picker for any colour. "This box"
// colours the selected box; "Every <level>" sets the board's default for its
// C4 level, which every box at that level without its own colour takes.
import { createMemo, createSignal, For, Show } from 'solid-js';
import type { BoxColors } from '../../types';
import { boxColors, longHex } from '../render/boxColors';
import { useBoard } from './context';

/** Light fills read on both themes; the card's text turns dark on them. */
export const FILLS = ['#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#d0bfff', '#1c2a3a'] as const;
export const STROKES = ['#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#e6edf3'] as const;

type Target = 'box' | 'level';
type Key = keyof BoxColors;

export default function StylePanel() {
  const s = useBoard();
  const [target, setTarget] = createSignal<Target>('box');
  const el = createMemo(() => {
    const sel = s.selection();
    return sel?.kind === 'element' ? s.hierarchy().byId.get(sel.id) ?? null : null;
  });
  const level = () => el()!.level;
  /** What the selected target holds now (not what is drawn: a box may be showing its level's). */
  const own = (): BoxColors => {
    const e = el()!;
    return target() === 'box' ? { fill: e.fill, stroke: e.stroke } : s.board()?.levelColors?.[e.level] ?? {};
  };
  const shown = (): BoxColors => boxColors(el()!, s.board() ?? {});

  const set = (key: Key, value: string | null, coalesce?: string) => {
    const e = el();
    if (!e) return;
    if (target() === 'box') s.edit({ type: 'setBoxColors', ids: [e.id], [key]: value }, coalesce);
    else s.edit({ type: 'setLevelColors', level: e.level, [key]: value }, coalesce);
  };

  const row = (key: Key, label: string, swatches: readonly string[]) => {
    const current = () => own()[key];
    const pickerKey = () => `color:${target()}:${key}:${el()?.id}`;
    return (
      <div class="style-row">
        <div class="style-label">{label}</div>
        <div class="style-swatches" role="radiogroup" aria-label={label}>
          <button
            class="swatch swatch-default"
            role="radio"
            aria-checked={!current()}
            title={target() === 'box' ? `Default: the ${level()} colour, or the theme's` : "Default: the theme's"}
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
              onInput={(e) => set(key, e.currentTarget.value, pickerKey())}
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
        <div class="seg style-target" role="group" aria-label="Colour">
          <button classList={{ on: target() === 'box' }} aria-pressed={target() === 'box'} onClick={() => setTarget('box')}
            title="Colour only the selected box">This box</button>
          <button classList={{ on: target() === 'level' }} aria-pressed={target() === 'level'} onClick={() => setTarget('level')}
            title={`The board's default for every ${level()}; a box's own colour still wins`}>Every {level()}</button>
        </div>
        {row('stroke', 'Stroke', STROKES)}
        {row('fill', 'Background', FILLS)}
        <Show when={target() === 'box' && (el()!.fill || el()!.stroke)}>
          <button class="link style-reset" onClick={() => s.edit({ type: 'setBoxColors', ids: [el()!.id], fill: null, stroke: null })}
            title={`Use the ${level()} colours again`}>Use the {level()} colours</button>
        </Show>
      </div>
    </Show>
  );
}
