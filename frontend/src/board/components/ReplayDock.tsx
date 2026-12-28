// The bottom dock: choose and run a workflow, reopen past runs, and drive
// the time machine. One row until there is a run to replay.
import { For, Show } from 'solid-js';
import { newId } from '../model/ids';
import { takenIds } from '../model/versions';
import { ranLabel } from '../replay/ran';
import { useBoard } from './context';
import PanelResizer from './PanelResizer';
import type { PanelSizes } from './panelSizes';
import FrameLog from './FrameLog';
import PacketInspector from './PacketInspector';
import ReplayControls from './ReplayControls';

export default function ReplayDock(p: { sizes: PanelSizes }) {
  const s = useBoard();
  let body: HTMLDivElement | undefined;
  const workflows = () => s.board()?.workflows ?? [];

  const newWorkflow = () => {
    const b = s.board();
    const sel = s.selection();
    const entry = sel?.kind === 'element' ? sel.id : b?.elements[0]?.id;
    if (!b || !entry) return;
    const id = newId('workflow', takenIds(b).workflows);
    if (s.edit({ type: 'addWorkflow', workflow: { id, name: 'New workflow', entry, seed: 1, request: { kind: 'request', protocol: 'https', headers: {}, body: {} } } })) {
      s.setSelection({ kind: 'workflow', id });
      void s.selectWorkflow(id);
    }
  };

  return (
    <section class="replay-dock" aria-label="Workflows and replay">
      <Show when={s.trace()}>
        <PanelResizer side="bottom" sizes={p.sizes} label="Resize the replay log" measure={() => body?.getBoundingClientRect().height} />
      </Show>
      <div class="dock-bar">
        <label class="dock-workflow">
          <span class="field-label">Workflow</span>
          {/* Chosen on the options: an edit makes them anew, and a `value`
              set on the select would not be set again. */}
          <select onChange={(e) => void s.selectWorkflow(e.currentTarget.value || null)}>
            <option value="" selected={!s.activeWorkflow()}>—</option>
            <For each={workflows()}>{(w) => <option value={w.id} selected={w.id === s.activeWorkflow()}>{w.name}</option>}</For>
          </select>
        </label>
        <button
          class="primary-btn"
          disabled={!s.activeWorkflow() || s.running()}
          onClick={() => void s.runWorkflow(s.activeWorkflow()!)}
        >
          {s.running() ? 'Running…' : '▶ Run'}
        </button>
        <Show when={s.activeWorkflow()}>
          <button class="text-btn" onClick={() => s.setSelection({ kind: 'workflow', id: s.activeWorkflow()! })}>Edit</button>
        </Show>
        <button class="text-btn" disabled={!s.board()?.elements.length} onClick={newWorkflow}>+ New</button>
        <Show when={s.runs().length}>
          <label class="dock-runs">
            <span class="field-label">Past runs</span>
            <select onChange={(e) => e.currentTarget.value && void s.openRun(e.currentTarget.value)}>
              <option value="">{s.runs().length} recorded</option>
              <For each={s.runs()}>
                {(r) => (
                  <option value={r.id} selected={r.id === s.openedRun()}>
                    {[new Date(r.createdAt).toLocaleTimeString(), `${r.frames} frames`, ranLabel(r.ran)].filter(Boolean).join(' · ')}
                  </option>
                )}
              </For>
            </select>
          </label>
        </Show>
        <Show when={!s.trace()}>
          <span class="muted small">Run a workflow to replay it here.</span>
        </Show>
        <span class="dock-spacer" />
        <label class="toggle" title="Re-run the replay after each edit, keeping your place">
          <input type="checkbox" checked={s.autoRerun()} onChange={(e) => s.setAutoRerun(e.currentTarget.checked)} /> live re-run
        </label>
        <label class="toggle" title="Open whichever level the packet is on">
          <input type="checkbox" checked={s.follow()} onChange={(e) => s.setFollow(e.currentTarget.checked)} /> follow packet
        </label>
        <Show when={s.trace()}>
          {(t) => (
            <span class="dock-outcome" classList={{ error: t().outcome.status >= 400 }}>
              {t().outcome.status} in {Math.round(t().outcome.durationMs)} ms · {t().lanes.length} lane{t().lanes.length === 1 ? '' : 's'}
              <Show when={t().truncated}> · ⚠ {t().truncated}</Show>
            </span>
          )}
        </Show>
      </div>
      <Show when={s.trace()}>
        <ReplayControls />
        <div ref={body} class="dock-body">
          <FrameLog />
          <PacketInspector />
        </div>
      </Show>
    </section>
  );
}
