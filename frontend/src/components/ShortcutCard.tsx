import { For, Show, createMemo, createSignal } from 'solid-js';
import { getShortcutState, setEditingShortcut } from '../store';
import { runShortcut, stopShortcut } from '../lib/commands';
import { runKey } from '../lib/runKey';
import { commandName } from '../lib/commandName';
import { secondClick } from '../lib/secondClick';
import InlineConfirm from './InlineConfirm';
import type { Shortcut, Project } from '../types';

interface ShortcutCardProps {
  shortcut: Shortcut;
  project: Project;
  onDelete: (id: string) => void;
}

export default function ShortcutCard(props: ShortcutCardProps) {
  const state = () => getShortcutState(runKey(props.project.id, props.shortcut.id));
  // A shortcut is a sequence put together by hand, so ✕ asks first.
  const [deleting, setDeleting] = createSignal(false);
  // Deleting a command takes it out of every shortcut, which can leave one with
  // nothing to run: running that would report success for doing nothing.
  const runnable = () => props.shortcut.commandIds.some(cid => props.project.commands.some(c => c.id === cid));

  const cardClass = createMemo(() => {
    const s = state();
    let cls = 'shortcut-card';
    if (s.running) cls += ' sc-running';
    else if (s.finalState) cls += ' sc-' + s.finalState;
    return cls;
  });

  function handleRun(e: MouseEvent) {
    e.stopPropagation();
    if (secondClick(e)) return;
    runShortcut(props.shortcut);
  }

  function handleStop(e: MouseEvent) {
    e.stopPropagation();
    if (secondClick(e)) return;
    void stopShortcut(props.shortcut, props.project);
  }

  function handleEdit(e: MouseEvent) {
    e.stopPropagation();
    setEditingShortcut(props.shortcut.id);
  }

  function handleDelete(e: MouseEvent) {
    e.stopPropagation();
    setDeleting(true);
  }

  return (
    <div class={cardClass()} id={`shortcut-${props.shortcut.id}`}>
      <div class="shortcut-row">
        <span class="sc-name" title={props.shortcut.name}>{props.shortcut.name}</span>
        {/* The question takes the steps' room: beside them it crushed both. */}
        <Show
          when={!deleting()}
          fallback={
            <InlineConfirm
              label={`Delete ${props.shortcut.name}?`}
              question="Delete shortcut?"
              keep="Keep"
              action="Delete"
              onKeep={() => setDeleting(false)}
              onAction={() => props.onDelete(props.shortcut.id)}
            />
          }
        >
          <div class="sc-steps">
            <For each={props.shortcut.commandIds} fallback={<em class="sc-missing">no commands</em>}>
              {(cid, idx) => {
                const cmd = () => props.project.commands.find(c => c.id === cid);
                const stepState = () => state().steps[idx()];
                const stepClass = () => {
                  const ss = stepState();
                  return ss ? `sc-step sc-step-${ss}` : 'sc-step';
                };
                return (
                  <>
                    {idx() > 0 && <span class="sc-arrow">→</span>}
                    <span class={stepClass()} data-index={idx()} title={cmd() && commandName(cmd()!)}>
                      {cmd() ? commandName(cmd()!) : <em class="sc-missing">deleted</em>}
                    </span>
                  </>
                );
              }}
            </For>
          </div>
          <div class="sc-actions">
            <button class="sc-edit-btn" title="Edit shortcut" onClick={handleEdit}>✎</button>
            <button class="sc-delete-btn" title="Delete shortcut" onClick={handleDelete}>✕</button>
            <Show
              when={state().running}
              fallback={
                <button
                  class="sc-run-btn"
                  disabled={!runnable()}
                  title={runnable() ? undefined : 'Nothing to run: edit it to pick commands'}
                  onClick={handleRun}
                >
                  ▶ Run
                </button>
              }
            >
              <button class="sc-stop-btn" title="Stop this shortcut" onClick={handleStop}>■ Stop</button>
            </Show>
          </div>
        </Show>
      </div>
    </div>
  );
}
