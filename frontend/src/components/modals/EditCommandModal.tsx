import Checkbox from '../Checkbox';
import { Show, Index, createSignal, createEffect, on } from 'solid-js';
import { selectedProject, editingCmd, setEditingCmd, getCmdState, rowKey } from '../../store';
import { deleteCommand, insertCommand, saveCommand } from '../../lib/projectEdits';
import { copyLabel } from '../../lib/commandCopy';
import { uid } from '../../lib/utils';
import { fitHeight } from '../../lib/fitHeight';
import { go } from '../../wails';
import { applyMarkdownOp, shortcutOp, type MarkdownOp } from '../../lib/markdownEditor';
import { platform, withMod } from '../../lib/platform';
import { replaceText } from '../../lib/textareaEdit';
import { commandName } from '../../lib/commandName';
import { createDiscardGuard } from '../../lib/discardGuard';
import DiscardConfirm from './DiscardConfirm';
import { focusLast } from '../../lib/focusLast';
import { takeFocus } from '../../lib/takeFocus';
import type { CommandConfig } from '../../types';

const TOOLBAR_OPS: Array<{ op: MarkdownOp; label: string; title: string }> = [
  { op: 'bold', label: 'B', title: `Bold (${withMod('B')})` },
  { op: 'italic', label: 'I', title: `Italic (${withMod('I')})` },
  { op: 'link', label: '🔗', title: 'Link' },
  { op: 'list', label: '•', title: 'List' },
  { op: 'code', label: '</>', title: 'Code' },
];

export default function EditCommandModal() {
  const [label, setLabel] = createSignal('');
  const [group, setGroup] = createSignal('');
  const [command, setCommand] = createSignal('');
  const [workingDir, setWorkingDir] = createSignal('');
  const [description, setDescription] = createSignal('');
  const [interactive, setInteractive] = createSignal(false);
  let descriptionRef: HTMLTextAreaElement | undefined;
  let labelRef: HTMLInputElement | undefined;
  let duplicating = false;
  let box: HTMLDivElement | undefined;
  const [preHooks, setPreHooks] = createSignal<string[]>([]);
  const [postHooks, setPostHooks] = createSignal<{ command: string; timeout: string }[]>([]);
  const [confirmingDelete, setConfirmingDelete] = createSignal(false);
  const [problem, setProblem] = createSignal('');

  const cmd = (): CommandConfig | null => {
    const proj = selectedProject();
    const id = editingCmd();
    if (!proj || !id) return null;
    return proj.commands.find(c => c.id === id) || null;
  };

  const form = () =>
    JSON.stringify([label(), group(), command(), workingDir(), description(), interactive(), preHooks(), postHooks()]);
  let loaded = '';
  const guard = createDiscardGuard(() => !!editingCmd(), () => form() !== loaded);

  // Loaded when a command is opened, not when it changes underneath: a save
  // that fails puts the command back, and must not put the form back with it.
  createEffect(on(editingCmd, () => {
    const c = cmd();
    setProblem('');
    // Reset here, not on close: Escape closes the editor without it, and the
    // question must not wait for the next command opened.
    setConfirmingDelete(false);
    if (c) {
      setLabel(c.label || '');
      setGroup(c.group || '');
      setCommand(c.command || '');
      setWorkingDir(c.workingDir || '');
      setDescription(c.description || '');
      setInteractive(c.interactive || false);
      setPreHooks(c.preCommands ? [...c.preCommands] : []);
      setPostHooks(
        c.postCommands
          ? c.postCommands.map(p => ({ command: p.command, timeout: p.timeout ? String(p.timeout) : '' }))
          : []
      );
      loaded = form();
    }
  }));

  function close() {
    setEditingCmd(null);
  }

  function handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget && guard.mayClose()) close();
  }

  /** `c` as the form has it, or null with what is wrong said. */
  function edited(c: CommandConfig): CommandConfig | null {
    const l = label().trim();
    const co = command().trim();
    const wrong = !co ? 'Enter the shell command.'
      // A yv.yaml command may have no label, and may stay that way.
      : !l && c.label ? 'Enter a label.' : '';
    setProblem(wrong);
    if (wrong) return null;
    return {
      id: c.id,
      label: l,
      group: group().trim(),
      command: co,
      workingDir: workingDir().trim(),
      description: description().trim(),
      interactive: interactive(),
      preCommands: preHooks().filter(h => h.trim()),
      postCommands: postHooks()
        .filter(h => h.command.trim())
        .map(h => ({
          command: h.command.trim(),
          timeout: h.timeout ? parseInt(h.timeout, 10) || 0 : 0,
        })),
    };
  }

  async function handleSave() {
    const c = cmd();
    const proj = selectedProject();
    if (!c || !proj) return;
    const next = edited(c);
    if (next && (await saveCommand(proj.id, next))) close();
  }

  // What the form shows becomes a new command; the original stays as it was.
  async function handleDuplicate() {
    const c = cmd();
    const proj = selectedProject();
    // A second click while the first is saving would add another.
    if (!c || !proj || duplicating) return;
    const next = edited(c);
    if (!next) return;
    const taken = new Set(proj.commands.map((x) => x.label));
    const copy = { ...next, id: uid(), label: copyLabel(next.label, c.label, taken) };
    duplicating = true;
    const added = await insertCommand(proj.id, c.id, copy);
    duplicating = false;
    if (!added) return;
    setEditingCmd(copy.id);
    queueMicrotask(() => { labelRef?.focus(); labelRef?.select(); });
  }

  async function handleDelete() {
    const proj = selectedProject();
    const c = cmd();
    if (proj && c && (await deleteCommand(proj.id, c.id))) close();
  }

  async function handleBrowse() {
    const path = await go.PickFolder();
    if (path) setWorkingDir(path);
  }

  function addPreHook() {
    setPreHooks(prev => [...prev, '']);
    focusLast(box, '.pre-hook-input');
  }

  function updatePreHook(idx: number, value: string) {
    setPreHooks(prev => prev.map((h, i) => i === idx ? value : h));
  }

  function removePreHook(idx: number) {
    setPreHooks(prev => prev.filter((_, i) => i !== idx));
  }

  function addPostHook() {
    setPostHooks(prev => [...prev, { command: '', timeout: '' }]);
    focusLast(box, '.post-hook-input');
  }

  function updatePostHook(idx: number, field: 'command' | 'timeout', value: string) {
    setPostHooks(prev => prev.map((h, i) => i === idx ? { ...h, [field]: value } : h));
  }

  function removePostHook(idx: number) {
    setPostHooks(prev => prev.filter((_, i) => i !== idx));
  }

  function handleToolbarOp(op: MarkdownOp) {
    const el = descriptionRef;
    if (!el) return;
    const result = applyMarkdownOp(el.value, el.selectionStart, el.selectionEnd, op);
    // Its input event sets the description.
    replaceText(el, result.text);
    el.focus();
    el.setSelectionRange(result.start, result.end);
  }

  return (
    <Show when={editingCmd()}>
      <div class="modal-overlay" onClick={handleOverlayClick}>
        <div class="modal-box edit-command-box" ref={box}>
          <div class="modal-title">Edit Command</div>
          <input ref={(el) => { labelRef = el; takeFocus(el); }} placeholder="Label" value={label()} onInput={e => setLabel(e.currentTarget.value)} />
          <input placeholder="Group" value={group()} onInput={e => setGroup(e.currentTarget.value)} />
          {/* A textarea, here and for the hooks: a command may be several lines,
              which a one-line box runs together as soon as it is typed in. */}
          <textarea
            class="shell-lines"
            rows={1}
            spellcheck={false}
            autocomplete="off"
            placeholder="shell command…"
            value={command()}
            ref={(el) => fitHeight(el, command)}
            onInput={e => setCommand(e.currentTarget.value)}
          />
          <div class="add-cmd-dir-row">
            <input
              placeholder="Working dir (optional, defaults to project path)"
              value={workingDir()}
              onInput={e => setWorkingDir(e.currentTarget.value)}
              style={{ "font-family": "var(--mono)", "font-size": "12px" }}
            />
            <button class="add-cmd-dir-pick" type="button" onClick={handleBrowse}>Browse</button>
          </div>

          <div class="description-section">
            <div class="description-toolbar">
              <Index each={TOOLBAR_OPS}>
                {(item) => (
                  <button type="button" title={item().title} onClick={() => handleToolbarOp(item().op)}>
                    {item().label}
                  </button>
                )}
              </Index>
            </div>
            <textarea
              ref={descriptionRef}
              class="description-input"
              placeholder="Notes about this command, as markdown (optional)…"
              value={description()}
              onInput={e => setDescription(e.currentTarget.value)}
              onKeyDown={(e) => {
                const op = shortcutOp(e, platform);
                if (!op) return;
                e.preventDefault();
                handleToolbarOp(op);
              }}
            />
          </div>

          <label class="interactive-toggle">
            <Checkbox
              checked={interactive()}
              onChange={e => setInteractive(e.currentTarget.checked)}
            />
            Interactive — accepts stdin input while running
          </label>

          <div class="pre-hooks-section">
            <div class="pre-hooks-header">Pre-hook Commands</div>
            {/* Index, not For: For keys by value for a string list, so every
                keystroke changed the key, rebuilt the row, and dropped focus. */}
            <Index each={preHooks()}>
              {(hook, idx) => (
                <div class="pre-hook-row">
                  <textarea
                    class="shell-lines pre-hook-input"
                    rows={1}
                    spellcheck={false}
                    autocomplete="off"
                    placeholder="shell command…"
                    value={hook()}
                    ref={(el) => fitHeight(el, hook)}
                    onInput={e => updatePreHook(idx, e.currentTarget.value)}
                  />
                  <button class="pre-hook-del-btn" type="button" onClick={() => removePreHook(idx)}>✕</button>
                </div>
              )}
            </Index>
            <button type="button" onClick={addPreHook} style={{ background: "transparent", border: "1px dashed var(--border)", color: "var(--muted)", "border-radius": "var(--radius)", padding: "5px 10px", cursor: "pointer", "font-size": "11px", "text-align": "left" }}>
              + Add pre-hook
            </button>
          </div>

          <div class="pre-hooks-section">
            <div class="pre-hooks-header">
              Post-hook Commands <span class="hook-hint">run after main starts · default 120 s timeout</span>
            </div>
            <Index each={postHooks()}>
              {(hook, idx) => (
                <div class="post-hook-row">
                  <textarea
                    class="shell-lines post-hook-input"
                    rows={1}
                    spellcheck={false}
                    autocomplete="off"
                    placeholder="shell command…"
                    value={hook().command}
                    ref={(el) => fitHeight(el, () => hook().command)}
                    onInput={e => updatePostHook(idx, 'command', e.currentTarget.value)}
                  />
                  <input
                    class="post-hook-timeout"
                    type="number"
                    placeholder="120"
                    value={hook().timeout}
                    min="1"
                    max="3600"
                    title="Timeout in seconds (default: 120)"
                    onInput={e => updatePostHook(idx, 'timeout', e.currentTarget.value)}
                  />
                  <span class="post-hook-timeout-label">s</span>
                  <button class="pre-hook-del-btn" type="button" onClick={() => removePostHook(idx)}>✕</button>
                </div>
              )}
            </Index>
            <button type="button" onClick={addPostHook} style={{ background: "transparent", border: "1px dashed var(--border)", color: "var(--muted)", "border-radius": "var(--radius)", padding: "5px 10px", cursor: "pointer", "font-size": "11px", "text-align": "left" }}>
              + Add post-hook
            </button>
          </div>

          <div class="danger-zone">
            <Show when={!confirmingDelete()}>
              <button class="btn-danger" onClick={() => setConfirmingDelete(true)}>Delete Command</button>
            </Show>
            <Show when={confirmingDelete()}>
              <div class="delete-confirm-row">
                <span class="delete-confirm-label">
                  Delete "{cmd() && commandName(cmd()!)}"?{getCmdState(rowKey(cmd()?.id ?? '')).running && ' It is running and will be stopped.'}
                </span>
                <button class="btn-cancel" onClick={() => setConfirmingDelete(false)}>Cancel</button>
                <button class="btn-danger" onClick={handleDelete}>Yes, delete</button>
              </div>
            </Show>
          </div>
          <Show when={problem()}>
            <div class="modal-error" role="alert">{problem()}</div>
          </Show>
          <DiscardConfirm guard={guard} onDiscard={close} />
          <div class="modal-footer">
            <button class="btn-cancel" title="Add what is shown as a new command" onClick={handleDuplicate}>Duplicate</button>
            <button class="btn-cancel" onClick={close}>Cancel</button>
            <button class="btn-primary" data-save onClick={handleSave}>Save</button>
          </div>
        </div>
      </div>
    </Show>
  );
}
