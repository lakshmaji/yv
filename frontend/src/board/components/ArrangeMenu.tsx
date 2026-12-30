// The toolbar's Arrange menu: how each level is laid out, how arrows are
// drawn, and whether they are coloured by protocol. Every choice is an edit,
// so it is saved with the board, exported in its YAML, and undoable.
import Checkbox from '../../components/Checkbox';
import { createSignal, For, onCleanup, Show } from 'solid-js';
import type { BoardLayout, EdgeStyle } from '../../types';
import { useBoard } from './context';
import { topDialog } from '../../lib/dialogs';

const LAYOUT_CHOICES: { value: BoardLayout; label: string; title: string }[] = [
  { value: 'grid', label: 'Grid', title: 'Rows in the order the boxes read' },
  { value: 'layered-lr', label: 'Layered →', title: 'Callers on the left, what they call to their right' },
  { value: 'layered-tb', label: 'Layered ↓', title: 'Callers at the top, what they call below' },
];

const ARROW_CHOICES: { value: EdgeStyle; label: string; title: string }[] = [
  { value: 'straight', label: 'Straight', title: 'Border to border' },
  { value: 'orthogonal', label: 'Bent', title: 'Horizontal and vertical runs that go round boxes' },
  { value: 'curved', label: 'Curved', title: 'Smooth curves leaving each box square' },
  { value: 'bus', label: 'Bus', title: 'Bent, with the arrows into one box sharing a trunk, then fanning out to their own ports' },
];

/** Whether `el` is rendered: neither it nor an ancestor is display: none. */
function shown(el: Element): boolean {
  for (let n: Element | null = el; n; n = n.parentElement) {
    if (getComputedStyle(n).display === 'none') return false;
  }
  return true;
}

export default function ArrangeMenu() {
  const s = useBoard();
  const [open, setOpen] = createSignal(false);
  let root!: HTMLDivElement;

  const layout = () => s.board()?.layout ?? 'grid';
  const edgeStyle = () => s.board()?.edgeStyle ?? 'straight';
  const byProtocol = () => s.board()?.edgeColors !== 'plain';
  const moved = () => s.board()?.elements.some((e) => e.birdsEye) ?? false;
  const drawn = () => s.board()?.relations.some((r) => r.route) ?? false;

  const outside = (e: PointerEvent) => {
    if (open() && !root.contains(e.target as Node)) setOpen(false);
  };
  const escape = (e: KeyboardEvent) => {
    if (!open() || e.key !== 'Escape') return;
    setOpen(false);
    // Another tab hides the board with CSS but keeps it mounted, and its
    // Escape (close a dialog, restore a terminal) must not be swallowed by a
    // menu nobody can see; nor may the Escape of a dialog or the search drawn
    // over the menu. There the menu just closes quietly.
    if (shown(root) && !topDialog()) e.stopPropagation();
  };
  window.addEventListener('pointerdown', outside, true);
  window.addEventListener('keydown', escape, true);
  onCleanup(() => {
    window.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('keydown', escape, true);
  });

  return (
    <div class="arrange" ref={root}>
      <button
        class="text-btn"
        aria-haspopup="dialog"
        aria-expanded={open()}
        onClick={() => setOpen(!open())}
        title="Arrangement, arrow style and colours"
      >Arrange ▾</button>
      <Show when={open()}>
        <div class="arrange-menu" role="dialog" aria-label="Arrangement and arrows">
          <div class="arrange-label">Layout</div>
          <div class="seg" role="group" aria-label="Layout">
            <For each={LAYOUT_CHOICES}>
              {(c) => (
                <button classList={{ on: layout() === c.value }} aria-pressed={layout() === c.value} title={c.title}
                  onClick={() => s.edit({ type: 'setLook', layout: c.value })}>{c.label}</button>
              )}
            </For>
          </div>
          <p class="muted small">
            The bird's-eye view lays every level out this way. Drag a box there (in Edit mode) to put it somewhere else;
            where you put it is saved.
          </p>
          <div class="arrange-actions">
            <button class="text-btn" disabled={s.view() !== 'levels'} onClick={() => s.arrangeOpenLevel()}
              title="Lay out the open level this way (undoable)">Arrange this level</button>
            <button class="text-btn" onClick={() => void s.autoArrange()}
              title={s.view() === 'levels'
                ? 'Lay out the open level, and every box expanded in place, with ELK (undoable)'
                : 'Lay out every level at once with ELK, nested (undoable)'}>Auto arrange</button>
            <button class="text-btn" disabled={!moved()} onClick={() => s.edit({ type: 'resetBirdsEye' })}
              title="Forget every box dragged in the bird's-eye view">Reset dragged boxes</button>
          </div>

          <div class="arrange-label">Arrows</div>
          <div class="seg" role="group" aria-label="Arrows">
            <For each={ARROW_CHOICES}>
              {(c) => (
                <button classList={{ on: edgeStyle() === c.value }} aria-pressed={edgeStyle() === c.value} title={c.title}
                  onClick={() => s.edit({ type: 'setLook', edgeStyle: c.value })}>{c.label}</button>
              )}
            </For>
          </div>
          <label class="arrange-check">
            <Checkbox checked={byProtocol()}
              onChange={(e) => s.edit({ type: 'setLook', edgeColors: e.currentTarget.checked ? 'protocol' : 'plain' })} />
            Colour arrows by protocol
          </label>
          <p class="muted small">
            In Edit mode, select an arrow and drag its line, its corners or its ends to draw it yourself.
          </p>
          <div class="arrange-actions">
            <button class="text-btn" disabled={!drawn()} onClick={() => s.edit({ type: 'resetRoutes' })}
              title="Let every arrow drawn by hand find its own way again (undoable)">Reset drawn arrows</button>
          </div>
          <p class="muted small">A connection's own colour, set in its inspector, always wins.</p>
        </div>
      </Show>
    </div>
  );
}
