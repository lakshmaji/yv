// The packet at the current frame, what this hop changed, and which
// transform did it — with a jump to where that transform is defined.
import { createMemo, For, Show } from 'solid-js';
import { diffPackets } from '../replay/diff';
import { focusShowing } from '../render/scene';
import { useBoard } from './context';

const show = (v: unknown) => (v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v));

export default function PacketInspector() {
  const s = useBoard();
  const frame = () => s.frame();
  /** The previous frame in the same lane: what this one changed. */
  const previous = createMemo(() => {
    const f = frame();
    const frames = s.trace()?.frames ?? [];
    if (!f) return undefined;
    for (let i = f.index - 1; i >= 0; i--) if (frames[i].lane === f.lane) return frames[i];
    return undefined;
  });
  const changes = createMemo(() => (frame() ? diffPackets(previous()?.packet, frame()!.packet) : []));

  const goToScope = () => {
    const t = frame()?.transform;
    if (!t) return;
    if (t.scope.kind === 'element') s.focusTo(focusShowing(s.hierarchy(), t.scope.id));
    s.setSelection(t.scope.kind === 'board' ? null : t.scope);
  };

  return (
    <div class="packet-inspector">
      <Show when={frame()} fallback={<p class="muted">Run a workflow to replay it here.</p>}>
        {(f) => (
          <>
            <div class="pi-head">
              <span class="pi-kind" classList={{ error: !!f().error }}>{f().kind}</span>
              <span>{s.hierarchy().byId.get(f().at)?.name ?? f().at}</span>
              <Show when={f().to}>{(to) => <span>→ {s.hierarchy().byId.get(to())?.name ?? to()}</span>}</Show>
              <Show when={f().packet.status}>{(st) => <span class="pi-status" classList={{ error: st() >= 400 }}>{st()}</span>}</Show>
            </div>
            <Show when={f().message}><p class="pi-message">{f().message}</p></Show>
            <Show when={f().transform}>
              {(t) => (
                <p class="pi-transform">
                  <button class="link" onClick={goToScope}>{t().name || t().id}</button>
                  {' '}<span class="muted small">({t().scope.kind}{t().skipped ? ', when was false' : ''}) {t().ops.join(' → ')}</span>
                </p>
              )}
            </Show>
            <h5>Changed at this step</h5>
            <Show when={changes().length} fallback={<p class="muted small">nothing</p>}>
              <ul class="diff">
                <For each={changes()}>
                  {(c) => (
                    <li class={`diff-${c.kind}`}>
                      <code>{c.path}</code>{' '}
                      <Show when={c.kind !== 'added'}><del>{show(c.before)}</del></Show>
                      <Show when={c.kind !== 'removed'}><ins>{show(c.after)}</ins></Show>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
            <h5>Packet</h5>
            <pre class="pi-json">{JSON.stringify({ kind: f().packet.kind, status: f().packet.status, headers: f().packet.headers, body: f().packet.body, meta: f().packet.meta }, null, 2)}</pre>
          </>
        )}
      </Show>
    </div>
  );
}
