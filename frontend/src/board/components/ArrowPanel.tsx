// The floating arrow panel, Excalidraw style: it appears at the canvas's left
// edge while an arrow is selected. Stroke colour, width and style, the
// arrow's shape, and what each end is drawn with. A choice equal to the
// default (thin, no start head, a triangle at the end) is stored as no
// choice, so the board file only says what the user changed.
import { createMemo, For, Show, type JSX } from 'solid-js';
import type { ArrowHead, BoardRelation, EdgeStyle, StrokeStyle } from '../../types';
import type { ArrowLook } from '../model/edits';
import { edgeColor } from '../render/colors';
import { longHex } from '../render/boxColors';
import { edgeLook, type EdgeLook } from '../render/edgeLook';
import { pickerSession } from './pickerSession';
import { STROKES } from './StylePanel';
import { useBoard } from './context';

/** A small line drawing for a button; stroke follows the text colour. */
const Icon = (p: { children: JSX.Element }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {p.children}
  </svg>
);

const WIDTH_ICONS: { value: EdgeLook['width']; label: string; w: number }[] = [
  { value: 'thin', label: 'Thin', w: 1.5 },
  { value: 'bold', label: 'Bold', w: 3 },
  { value: 'extra', label: 'Extra bold', w: 5 },
];
const DASH_ICONS: { value: StrokeStyle; label: string; dash: string }[] = [
  { value: 'solid', label: 'Solid', dash: '' },
  { value: 'dashed', label: 'Dashed', dash: '5 4' },
  { value: 'dotted', label: 'Dotted', dash: '0.1 4' },
];
const SHAPES: { value: EdgeStyle; label: string; path: string }[] = [
  { value: 'straight', label: 'Straight', path: 'M5 19 L19 5 M12 5 H19 V12' },
  { value: 'curved', label: 'Curved', path: 'M5 19 C5 9 10 6 18 6 M14 2 L18 6 L14 10' },
  { value: 'orthogonal', label: 'Elbow', path: 'M4 19 H11 V6 H19 M15 2 L19 6 L15 10' },
  { value: 'bus', label: 'Bus', path: 'M3 5 H10 V19 H3 M3 12 H19 M15 8 L19 12 L15 16' },
];
/**
 * Each head drawn at the right end of a short line. Functions, not elements:
 * a DOM node can sit in one place only, and both rows draw every head.
 */
const HEADS: { value: ArrowHead; label: string; mark: () => JSX.Element }[] = [
  { value: 'none', label: 'None', mark: () => null },
  { value: 'arrow', label: 'Arrow', mark: () => <path d="M14 7 L20 12 L14 17" /> },
  { value: 'triangle', label: 'Triangle', mark: () => <path d="M14 7 L20 12 L14 17 Z" fill="currentColor" /> },
  { value: 'dot', label: 'Dot', mark: () => <circle cx="18" cy="12" r="3" fill="currentColor" /> },
  { value: 'bar', label: 'Bar', mark: () => <path d="M20 6 V18" /> },
];

export default function ArrowPanel() {
  const s = useBoard();
  const rel = createMemo<BoardRelation | null>(() => {
    const sel = s.selection();
    return sel?.kind === 'relation' ? s.board()?.relations.find((r) => r.id === sel.id) ?? null : null;
  });
  const look = () => edgeLook([rel()!], rel()!.mode === 'async');
  const picker = pickerSession();
  const shape = (): EdgeStyle => rel()!.edgeStyle ?? s.board()?.edgeStyle ?? 'straight';
  const set = (l: ArrowLook, coalesce?: string) => {
    const r = rel();
    if (r) s.edit({ type: 'setArrowStyle', ids: [r.id], look: l }, coalesce);
  };

  /** A row of radio buttons, one per choice; the drawn value is the one checked. */
  function choices<T extends string>(label: string, items: readonly { value: T; label: string }[], current: () => T,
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

  const heads = (end: 'start' | 'end') => choices(end === 'start' ? 'Start' : 'End', HEADS, () => look()[end],
    (v) => set(end === 'start' ? { startHead: v } : { endHead: v }),
    (v) => (
      // The start's head points the other way.
      <Icon><g transform={end === 'start' ? 'matrix(-1 0 0 1 24 0)' : undefined}>
        <path d="M4 12 H19" />{HEADS.find((h) => h.value === v)!.mark()}
      </g></Icon>
    ));

  return (
    <Show when={rel()}>
      <div
        class="style-panel"
        role="dialog"
        aria-label="Arrow style"
        // Its own surface: a press here must not pan or deselect.
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <div class="style-row">
          <div class="style-label">Stroke</div>
          <div class="style-swatches" role="radiogroup" aria-label="Stroke">
            <button class="swatch swatch-default" role="radio" aria-checked={!rel()!.color} aria-label="Stroke: default"
              title="Default: the protocol's colour" onClick={() => set({ color: null })} />
            <For each={STROKES}>
              {(c) => (
                <button class="swatch" role="radio" aria-checked={rel()!.color?.toLowerCase() === c} aria-label={`Stroke: ${c}`}
                  title={c} style={{ background: c }} onClick={() => set({ color: c })} />
              )}
            </For>
            <span class="swatch-sep" />
            <label class="swatch swatch-custom" title="Any colour" style={{ background: edgeColor([rel()!], s.board()?.edgeColors) ?? 'transparent' }}>
              <input
                type="color"
                aria-label="Stroke: any colour"
                value={longHex(edgeColor([rel()!], s.board()?.edgeColors) ?? '#3d444d')}
                // One undo step for one use of the picker, however long it is dragged.
                onInput={(e) => set({ color: e.currentTarget.value }, picker.key(`arrow-color:${rel()?.id}`))}
                onChange={picker.end}
                onClick={picker.end}
              />
            </label>
          </div>
        </div>
        {choices('Stroke width', WIDTH_ICONS, () => look().width, (v) => set({ strokeWidth: v }),
          (v) => <Icon><path d="M4 12 H20" stroke-width={WIDTH_ICONS.find((w) => w.value === v)!.w * 1.3} /></Icon>)}
        {choices('Stroke style', DASH_ICONS, () => look().dash,
          (v) => set({ strokeStyle: v === (rel()!.mode === 'async' ? 'dashed' : 'solid') ? null : v }),
          (v) => <Icon><path d="M4 12 H20" stroke-dasharray={DASH_ICONS.find((d) => d.value === v)!.dash || undefined} /></Icon>)}
        {choices('Arrow type', SHAPES, shape, (v) => set({ edgeStyle: v === (s.board()?.edgeStyle ?? 'straight') ? null : v }),
          (v) => <Icon><path d={SHAPES.find((x) => x.value === v)!.path} /></Icon>)}
        <div class="style-label">Arrowheads</div>
        {heads('start')}
        {heads('end')}
      </div>
    </Show>
  );
}
