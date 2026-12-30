import Checkbox from '../Checkbox';
import { Show, For, createSignal, createEffect, on } from 'solid-js';
import { selectedProject, editingShortcut, setEditingShortcut } from '../../store';
import { saveShortcut } from '../../lib/projectEdits';
import { uid } from '../../lib/utils';
import { notify } from '../../lib/notify';
import { moveItem, slotAt } from '../../lib/reorder';
import { commandName } from '../../lib/commandName';
import { createDiscardGuard } from '../../lib/discardGuard';
import { takeFocus } from '../../lib/takeFocus';
import DiscardConfirm from './DiscardConfirm';
import type { Shortcut, CommandConfig } from '../../types';

export default function ShortcutModal() {
  const [name, setName] = createSignal('');
  const [orderedCmds, setOrderedCmds] = createSignal<{ cmd: CommandConfig; checked: boolean }[]>([]);
  const [nameError, setNameError] = createSignal(false);
  let containerRef: HTMLDivElement | undefined;

  const isNew = () => editingShortcut() === 'new';

  const shortcut = (): Shortcut | null => {
    const proj = selectedProject();
    const id = editingShortcut();
    if (!proj || !id || id === 'new') return null;
    return proj.shortcuts?.find(s => s.id === id) || null;
  };

  const form = () => JSON.stringify([name(), orderedCmds().filter(i => i.checked).map(i => i.cmd.id)]);
  let loaded = '';
  // The dialog stays open until the save is back: another press of Save would
  // make a second shortcut.
  let saving = false;
  const guard = createDiscardGuard(() => !!editingShortcut(), () => form() !== loaded);

  // Loaded when the dialog opens, not when the project changes underneath: a
  // save that fails puts it back, and must not put the form back with it.
  createEffect(on(editingShortcut, () => {
    const id = editingShortcut();
    if (!id) return;
    const proj = selectedProject();
    if (!proj) return;

    const sc = shortcut();
    setName(sc ? sc.name : '');
    setNameError(false);

    if (sc) {
      const checked = sc.commandIds
        .map(cid => proj.commands.find(c => c.id === cid))
        .filter(Boolean)
        .map(c => ({ cmd: c!, checked: true }));
      const unchecked = proj.commands
        .filter(c => !sc.commandIds.includes(c.id))
        .map(c => ({ cmd: c, checked: false }));
      setOrderedCmds([...checked, ...unchecked]);
    } else {
      setOrderedCmds(proj.commands.map(c => ({ cmd: c, checked: false })));
    }
    loaded = form();
  }));

  function close() {
    setEditingShortcut(null);
  }

  function handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget && guard.mayClose()) close();
  }

  function toggleCmd(cmdId: string) {
    setOrderedCmds(prev =>
      prev.map(item =>
        item.cmd.id === cmdId ? { ...item, checked: !item.checked } : item
      )
    );
  }

  async function handleSave() {
    const proj = selectedProject();
    if (!proj || saving) return;
    const n = name().trim();
    if (!n) {
      setNameError(true);
      return;
    }
    const commandIds = orderedCmds()
      .filter(item => item.checked)
      .map(item => item.cmd.id);
    if (commandIds.length === 0) {
      notify('Select at least one command.');
      return;
    }

    saving = true;
    const saved = await saveShortcut(proj.id, { id: shortcut()?.id ?? uid(), name: n, commandIds });
    saving = false;
    if (saved) close();
  }

  // Drag to reorder with pointer events, moving rows through the state only,
  // so what is shown is what is saved.
  const [dragging, setDragging] = createSignal<string | null>(null);

  function handlePointerDown(e: PointerEvent, cmdId: string) {
    if (e.button !== 0) return;
    // Or WebKit starts selecting text, which cancels the pointer.
    e.preventDefault();
    setDragging(cmdId);
    const move = (ev: PointerEvent) => dragTo(cmdId, ev.clientY);
    const end = () => {
      setDragging(null);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  function dragTo(cmdId: string, y: number) {
    const list = containerRef;
    if (!list) return;
    // Near an edge the list scrolls, so a step can go past what is in view.
    const box = list.getBoundingClientRect();
    if (y < box.top + 24) list.scrollTop -= 8;
    else if (y > box.bottom - 24) list.scrollTop += 8;
    const others = [...list.querySelectorAll<HTMLElement>('.sc-cmd-checkbox-row')]
      .filter(row => row.dataset.cmdid !== cmdId)
      .map(row => row.getBoundingClientRect());
    const to = slotAt(others.map(r => r.top + r.height / 2), y);
    setOrderedCmds(prev => moveItem(prev, prev.findIndex(i => i.cmd.id === cmdId), to));
  }

  return (
    <Show when={editingShortcut()}>
      <div class="modal-overlay" onClick={handleOverlayClick}>
        <div class="modal-box">
          <div class="modal-title">{isNew() ? 'New Shortcut' : 'Edit Shortcut'}</div>
          <input
            ref={takeFocus}
            placeholder="Shortcut name (e.g. Build & Deploy)"
            value={name()}
            onInput={e => { setName(e.currentTarget.value); setNameError(false); }}
            classList={{ 'input-error': nameError() }}
          />
          <div class="sc-cmd-list-header">Commands to run in order</div>
          <div class="sc-cmd-checkboxes" ref={containerRef}>
            <For each={orderedCmds()}>
              {(item) => (
                <div
                  class="sc-cmd-checkbox-row"
                  classList={{ 'sc-dragging': dragging() === item.cmd.id }}
                  data-cmdid={item.cmd.id}
                >
                  <span
                    class="sc-drag-handle"
                    title="Drag to reorder"
                    onPointerDown={(e) => handlePointerDown(e, item.cmd.id)}
                  >⠿</span>
                  <label class="sc-cmd-cb-label-wrap">
                    <Checkbox
                      class="sc-cmd-cb"
                      checked={item.checked}
                      onChange={() => toggleCmd(item.cmd.id)}
                    />
                    <span class="sc-cmd-cb-label" title={commandName(item.cmd)}>{commandName(item.cmd)}</span>
                  </label>
                  <span class="sc-cmd-cb-snippet" title={item.cmd.command}>{item.cmd.command}</span>
                </div>
              )}
            </For>
          </div>
          <DiscardConfirm guard={guard} onDiscard={close} />
          <div class="modal-footer">
            <button class="btn-cancel" onClick={close}>Cancel</button>
            <button class="btn-primary" data-save onClick={handleSave}>Save</button>
          </div>
        </div>
      </div>
    </Show>
  );
}
