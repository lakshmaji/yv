// Draw a logo or an icon: freehand strokes and text on a square canvas.
//
// The canvas is a plain <svg> driven by pointer events, so it works the same
// in WKWebView (macOS), WebKitGTK (Linux) and WebView2 (Windows) — nothing
// here needs HTML-in-Canvas or the clipboard. Every change is an edit through
// design/edits.ts, so undo and redo come for free; nothing is stored until
// Save, and the store writes it to PGlite.
import Checkbox from '../../components/Checkbox';
import { batch, createMemo, createSignal, For, Show } from 'solid-js';
import { isColor, MAX_ITEMS, MAX_POINTS, MAX_TEXT, SIZE, type Design, type DesignItem } from '../design/doc';
import { commitDesign, hitItem, redoDesign, startDesignHistory, undoDesign, type DesignEdit } from '../design/edits';
import { simplify } from '../design/simplify';
import { toDesign } from '../design/pointer';
import { designDataUrl, FONT_STACK, strokePath } from '../design/svg';
import { newId } from '../model/ids';
import { useBoard } from './context';
import { shifted, withMod } from '../../lib/platform';
import { onDialogKey } from '../../lib/dialogs';
import { takeFocus } from '../../lib/takeFocus';

export type Tool = 'pen' | 'text' | 'select' | 'eraser';

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: 'pen', label: '✎ Pen', key: 'p' },
  { id: 'text', label: 'T Text', key: 't' },
  { id: 'select', label: '↖ Select', key: 'v' },
  { id: 'eraser', label: '⌫ Eraser', key: 'e' },
];

export const SWATCHES = ['#0d1117', '#ffffff', '#f85149', '#f0883e', '#d29922', '#3fb950', '#39c5cf', '#58a6ff', '#a371f7', '#db61a2'];

export default function DesignEditor(p: { design: Design; onClose: () => void; onSaved?: (id: string) => void }) {
  const s = useBoard();
  const [history, setHistory] = createSignal(startDesignHistory(structuredClone(p.design.doc)));
  const [name, setName] = createSignal(p.design.name);
  const [tool, setTool] = createSignal<Tool>('pen');
  const [color, setColor] = createSignal('#58a6ff');
  const [width, setWidth] = createSignal(6);
  const [textSize, setTextSize] = createSignal(32);
  const [bold, setBold] = createSignal(true);
  const [selected, setSelected] = createSignal<string | null>(null);
  const [live, setLive] = createSignal<number[] | null>(null);
  const [drag, setDrag] = createSignal<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const [typing, setTyping] = createSignal<{ x: number; y: number } | null>(null);
  const [confirmClose, setConfirmClose] = createSignal(false);
  const [saving, setSaving] = createSignal(false);

  const doc = () => history().present;
  const dirty = () => history().past.length > 0 || name() !== p.design.name;
  const preview = createMemo(() => designDataUrl(doc()));
  const full = () => doc().items.length >= MAX_ITEMS;

  const edit = (e: DesignEdit, key?: string) => setHistory((h) => commitDesign(h, e, key));
  const undo = () => setHistory(undoDesign);
  const redo = () => setHistory(redoDesign);
  const ids = () => new Set(doc().items.map((i) => i.id));

  let svg!: SVGSVGElement;
  const at = (e: PointerEvent | MouseEvent) => toDesign(svg.getBoundingClientRect(), e.clientX, e.clientY);

  // Takes focus off a field, which also places text being typed.
  const letGo = () => (document.activeElement as HTMLElement | null)?.blur?.();

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    // Unprevented, WebKit selects the canvas as the pen drags, and the press
    // takes focus off the text box it has just opened, closing it.
    e.preventDefault();
    letGo();
    const pt = at(e);
    switch (tool()) {
      case 'pen':
        if (full()) return;
        svg.setPointerCapture?.(e.pointerId);
        setLive([pt.x, pt.y]);
        break;
      case 'text':
        setTyping(pt);
        break;
      case 'select': {
        const hit = hitItem(doc(), pt.x, pt.y);
        setSelected(hit?.id ?? null);
        if (hit) {
          svg.setPointerCapture?.(e.pointerId);
          setDrag({ id: hit.id, x: pt.x, y: pt.y, dx: 0, dy: 0 });
        }
        break;
      }
      case 'eraser':
        svg.setPointerCapture?.(e.pointerId);
        erase(pt.x, pt.y);
        setDrag({ id: '', x: pt.x, y: pt.y, dx: 0, dy: 0 });
        break;
    }
  };

  const erase = (x: number, y: number) => {
    const hit = hitItem(doc(), x, y);
    if (hit) edit({ type: 'remove', ids: [hit.id] });
  };

  const onMove = (e: PointerEvent) => {
    const pt = at(e);
    const l = live();
    if (l) {
      if (l.length < MAX_POINTS * 2) setLive([...l, pt.x, pt.y]);
      return;
    }
    const d = drag();
    if (!d) return;
    if (tool() === 'eraser') erase(pt.x, pt.y);
    else setDrag({ ...d, dx: pt.x - d.x, dy: pt.y - d.y });
  };

  const onUp = () => {
    const l = live();
    const d = drag();
    batch(() => {
      if (l) {
        edit({ type: 'add', item: { kind: 'stroke', id: newId('s', ids()), points: simplify(l), color: color(), width: width() } });
        setLive(null);
      }
      if (d && d.id && (d.dx || d.dy)) edit({ type: 'move', ids: [d.id], dx: d.dx, dy: d.dy });
      setDrag(null);
    });
  };

  const placeText = (t: { x: number; y: number }, value: string) => {
    // A box can blur again as it is removed, its text already placed or dropped.
    if (typing() !== t) return;
    setTyping(null);
    const text = value.slice(0, MAX_TEXT);
    if (!text.trim() || full()) return;
    const id = newId('t', ids());
    edit({ type: 'add', item: { kind: 'text', id, x: t.x, y: t.y, text, size: textSize(), color: color(), bold: bold() || undefined } });
    setSelected(id);
  };

  // Nothing is selected once the item is gone, by undo or the eraser.
  const selectedItem = () => doc().items.find((i) => i.id === selected()) ?? null;

  /**
   * Colour and size apply to what is selected, as well as to what comes next.
   * `dragging` marks a control that reports every step of a drag: one undo.
   */
  const pickColor = (c: string, dragging = false) => {
    if (!isColor(c)) return;
    setColor(c);
    const id = selectedItem()?.id;
    if (id) edit({ type: 'update', id, patch: { color: c } }, dragging ? `color:${id}` : undefined);
  };

  const offset = (it: DesignItem) => {
    const d = drag();
    return d && d.id === it.id ? `translate(${d.dx} ${d.dy})` : undefined;
  };

  const removeSelected = () => {
    const id = selectedItem()?.id;
    if (!id) return false;
    edit({ type: 'remove', ids: [id] });
    setSelected(null);
    return true;
  };

  const close = () => {
    letGo();
    if (dirty()) setConfirmClose(true);
    else p.onClose();
  };

  const save = async () => {
    letGo();
    setSaving(true);
    try {
      if (await s.saveDesign({ id: p.design.id, name: name(), doc: doc() })) {
        p.onSaved?.(p.design.id);
        p.onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  let overlay: HTMLDivElement | undefined;
  onDialogKey(() => overlay, (e) => {
    const typingInField = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && (key === 'z' || key === 'y') && !typingInField) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
      return;
    }
    if (typingInField) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (confirmClose()) setConfirmClose(false);
      else if (selectedItem()) setSelected(null);
      else close();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && removeSelected()) {
      e.preventDefault();
    } else if (!mod) {
      const t = TOOLS.find((x) => x.key === key);
      if (t) setTool(t.id);
    }
  });

  return (
    <div class="modal-overlay" ref={overlay} onClick={(e) => e.target === e.currentTarget && close()}>
      {/* Focused so no field behind, the component editor's included, takes its keys. */}
      <div class="modal-box design-editor" role="dialog" aria-label="Design editor" tabindex="-1" ref={takeFocus}>
        <div class="de-head">
          <input class="de-name" aria-label="Design name" maxLength={64} value={name()} onInput={(e) => setName(e.currentTarget.value)} />
          <div class="seg" role="group" aria-label="Tool">
            <For each={TOOLS}>
              {(t) => (
                <button classList={{ on: tool() === t.id }} aria-pressed={tool() === t.id} title={`${t.label} (${t.key.toUpperCase()})`} onClick={() => setTool(t.id)}>
                  {t.label}
                </button>
              )}
            </For>
          </div>
          <button class="icon-btn" title={`Undo (${withMod('Z')})`} aria-label="Undo" disabled={!history().past.length} onClick={undo}>↶</button>
          <button class="icon-btn" title={`Redo (${withMod(shifted('Z'))})`} aria-label="Redo" disabled={!history().future.length} onClick={redo}>↷</button>
        </div>

        <div class="de-body">
          <div class="de-stage">
            <svg
              ref={svg}
              class="de-canvas"
              data-tool={tool()}
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              role="img"
              aria-label="Drawing canvas"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <Show when={doc().background}>{(bg) => <rect width={SIZE} height={SIZE} rx="16" fill={bg()} />}</Show>
              <For each={doc().items}>
                {(it) =>
                  it.kind === 'stroke' ? (
                    <path
                      data-item={it.id}
                      d={strokePath(it.points)}
                      fill="none"
                      stroke={it.color}
                      stroke-width={it.width}
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      transform={offset(it)}
                    />
                  ) : (
                    <text data-item={it.id} x={it.x} y={it.y} font-size={String(it.size)} font-family={FONT_STACK} font-weight={it.bold ? '700' : '400'} fill={it.color} transform={offset(it)}>
                      {it.text}
                    </text>
                  )
                }
              </For>
              <Show when={live()}>
                {(l) => <path class="de-live" d={strokePath(l())} fill="none" stroke={color()} stroke-width={width()} stroke-linecap="round" stroke-linejoin="round" />}
              </Show>
              <Show when={selectedItem()}>
                {(it) => {
                  // A dashed box round what is selected; text is measured roughly, which is enough to see it.
                  const box = () => {
                    const i = it();
                    if (i.kind === 'text') return { x: i.x - 2, y: i.y - i.size, w: i.text.length * i.size * 0.6 + 4, h: i.size + 4 };
                    const xs = i.points.filter((_, j) => j % 2 === 0), ys = i.points.filter((_, j) => j % 2 === 1);
                    const pad = i.width / 2 + 2;
                    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
                  };
                  return <rect class="de-selection" x={box().x} y={box().y} width={box().w} height={box().h} transform={offset(it())} />;
                }}
              </Show>
            </svg>
            <Show when={typing()} keyed>
              {(t) => (
                <input
                  class="de-text-input"
                  aria-label="Text to place"
                  maxLength={MAX_TEXT}
                  style={{ left: `${(t.x / SIZE) * 100}%`, top: `${(t.y / SIZE) * 100}%` }}
                  ref={(el) => queueMicrotask(() => el.focus())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') placeText(t, e.currentTarget.value);
                    else if (e.key === 'Escape') {
                      e.stopPropagation();
                      setTyping(null);
                    }
                  }}
                  onBlur={(e) => placeText(t, e.currentTarget.value)}
                />
              )}
            </Show>
          </div>

          <aside class="de-side">
            <div class="field">
              <span class="field-label">Colour</span>
              <div class="de-swatches">
                <For each={SWATCHES}>
                  {(c) => <button class="de-swatch" classList={{ on: color() === c }} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => pickColor(c)} />}
                </For>
                <input type="color" aria-label="Custom colour" value={color().length === 7 ? color() : '#000000'} onInput={(e) => pickColor(e.currentTarget.value, true)} />
              </div>
            </div>
            <label class="field">
              <span class="field-label">Pen width: {width()}</span>
              <input type="range" min="1" max="24" value={width()} onInput={(e) => setWidth(e.currentTarget.valueAsNumber)} />
            </label>
            <label class="field">
              <span class="field-label">Text size: {textSize()}</span>
              <input type="range" min="8" max="96" value={textSize()} onInput={(e) => {
                setTextSize(e.currentTarget.valueAsNumber);
                const it = selectedItem();
                if (it?.kind === 'text') edit({ type: 'update', id: it.id, patch: { size: e.currentTarget.valueAsNumber } }, `size:${it.id}`);
              }} />
            </label>
            <label class="field ce-check">
              <Checkbox checked={bold()} onChange={(e) => setBold(e.currentTarget.checked)} />
              <span>Bold text</span>
            </label>
            <div class="field">
              <span class="field-label">Background</span>
              <div class="de-row">
                <button class="text-btn" onClick={() => edit({ type: 'background', color: color() })}>Use colour</button>
                <button class="text-btn" disabled={!doc().background} onClick={() => edit({ type: 'background' })}>None</button>
              </div>
            </div>
            <Show when={selectedItem()}>
              {(it) => (
                <div class="field">
                  <span class="field-label">Selected</span>
                  <div class="de-row">
                    <button class="text-btn" onClick={() => edit({ type: 'raise', id: it().id, to: 'front' })}>To front</button>
                    <button class="text-btn" onClick={() => edit({ type: 'raise', id: it().id, to: 'back' })}>To back</button>
                    <button class="text-btn danger" onClick={removeSelected}>Delete</button>
                  </div>
                </div>
              )}
            </Show>
            <button class="text-btn danger" disabled={!doc().items.length} onClick={() => edit({ type: 'clear' })}>Clear all</button>
            <div class="field">
              <span class="field-label">As an icon</span>
              <div class="de-previews" aria-label="Previews">
                <img src={preview()} alt="" width="16" height="16" />
                <img src={preview()} alt="" width="32" height="32" />
                <img src={preview()} alt="" width="64" height="64" />
              </div>
            </div>
            <Show when={full()}>
              <p class="muted small">This design has the most items it can hold ({MAX_ITEMS}).</p>
            </Show>
          </aside>
        </div>

        <Show when={confirmClose()}>
          <div class="ce-confirm" role="alert">
            <p>Close without saving? Your changes to “{p.design.name}” will be lost.</p>
            <div class="ce-confirm-actions">
              <button class="btn-cancel" onClick={() => setConfirmClose(false)}>Keep drawing</button>
              <button class="btn-danger" onClick={p.onClose}>Discard</button>
            </div>
          </div>
        </Show>

        <div class="modal-footer">
          <button class="btn-cancel" onClick={close}>Cancel</button>
          <button class="btn-primary" data-save disabled={saving()} onClick={() => void save()}>Save design</button>
        </div>
      </div>
    </div>
  );
}
