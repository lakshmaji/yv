// Edits the transforms attached at one scope — the board, an element at any
// level, a relation, or a workflow. Every change is one edit through the
// store, so it is undoable and, with a trace loaded, re-runs the replay.
import Checkbox from '../../components/Checkbox';
import Select from '../../components/Select';
import { Index, Show } from 'solid-js';
import type { OpName, Transform, TransformOp } from '../../types';
import { newId } from '../model/ids';
import { MAX_FIELD, MAX_OPS, MAX_SCRIPT, MAX_TRANSFORMS } from '../model/limits';
import { scopeKey, type Scope } from '../model/scope';
import { BOX_OPS, OP_NAMES } from '../transform/names';
import { transformsAt } from '../transform/resolve';
import { useBoard } from './context';
import JsonField from './JsonField';

/** Example arguments shown when an op is picked, so the shape is discoverable. */
export const OP_EXAMPLES: Record<OpName, Record<string, unknown> | undefined> = {
  setHeader: { name: 'x-example', value: '1' },
  removeHeader: { name: 'authorization' },
  setField: { path: 'order.total', value: 0 },
  removeField: { path: 'card.number' },
  setMeta: { key: 'tier', value: 'gold' },
  authCheck: { header: 'authorization' },
  cacheLookup: { hitRate: 0.7, respondOnHit: false },
  route: { to: ['element-id'] },
  fanOut: undefined,
  enqueue: undefined,
  delay: { ms: 50, jitter: 20 },
  fail: { probability: 0.1, status: 503, message: 'unavailable' },
  respond: { status: 200 },
  rateLimit: { rejectRate: 0.05 },
  skip: undefined,
  log: { message: 'hello' },
};

/** An op with its own copy of the example: JsonField tells ops apart by their arguments. */
const exampleOp = (op: OpName): TransformOp =>
  (OP_EXAMPLES[op] ? { op, args: structuredClone(OP_EXAMPLES[op]) } : { op });

export default function TransformEditor(p: { scope: Scope; title?: string }) {
  const s = useBoard();
  const list = () => (s.board() ? transformsAt(s.board()!, p.scope) : []);
  return (
    <TransformList
      list={list()}
      title={p.title}
      dataScope={scopeKey(p.scope)}
      coalescePrefix={`tf:${scopeKey(p.scope)}`}
      onRelation={p.scope.kind === 'relation'}
      newId={() => newId('transform', s.board() ? s.transformIds(s.board()!) : undefined)}
      onChange={(next, coalesce) => s.edit({ type: 'setTransforms', scope: p.scope, transforms: next }, coalesce)}
    />
  );
}

/**
 * The editing UI for a list of transforms, owned by whoever passes it in: a
 * scope on the board, or a component's defaults in the component editor.
 * `coalesce` keys let an owner merge a run of keystrokes into one undo step.
 */
export function TransformList(p: {
  list: Transform[];
  onChange: (next: Transform[], coalesce?: string) => void;
  newId: () => string;
  title?: string;
  dataScope?: string;
  coalescePrefix?: string;
  onRelation?: boolean;
}) {
  const list = () => p.list;
  const key = (id: string, field: string) => `${p.coalescePrefix ?? 'tf'}:${id}:${field}`;

  const save = (next: Transform[], coalesce?: string) => p.onChange(next, coalesce);
  const update = (i: number, patch: Partial<Transform>, coalesce?: string) =>
    save(list().map((t, j) => (j === i ? { ...t, ...patch } : t)), coalesce);
  const updateOps = (i: number, ops: TransformOp[]) => update(i, { ops: ops.length ? ops : undefined });

  const add = () => {
    save([...list(), { id: p.newId(), name: 'new transform', ops: [exampleOp('setHeader')] }]);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...list()];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };

  return (
    <section class="transforms" data-scope={p.dataScope}>
      <header class="panel-subhead">
        <span>{p.title ?? 'Transforms'}</span>
        <button class="text-btn" onClick={add} disabled={list().length >= MAX_TRANSFORMS}>+ Add</button>
      </header>
      <Show when={list().length === 0}>
        <p class="muted small">None. A transform changes the packet as it passes here.</p>
      </Show>
      <Index each={list()}>
        {(t, i) => (
          <div class="transform" classList={{ disabled: !!t().disabled }}>
            <div class="transform-head">
              <Checkbox
                title="Enabled"
                checked={!t().disabled}
                onChange={(e) => update(i, { disabled: e.currentTarget.checked ? undefined : true })}
              />
              <input
                class="transform-name"
                value={t().name ?? ''}
                maxLength={MAX_FIELD}
                placeholder={t().id}
                onInput={(e) => update(i, { name: e.currentTarget.value || undefined }, key(t().id, 'name'))}
              />
              <button class="icon-btn" title="Move up" onClick={() => move(i, -1)}>↑</button>
              <button class="icon-btn" title="Move down" onClick={() => move(i, 1)}>↓</button>
              <button class="icon-btn danger" title="Remove" onClick={() => save(list().filter((_, j) => j !== i))}>✕</button>
            </div>
            <label class="field">
              <span class="field-label">when (JS expression over headers, body, meta)</span>
              <input
                class="mono"
                value={t().when ?? ''}
                maxLength={MAX_FIELD}
                placeholder="always"
                onInput={(e) => update(i, { when: e.currentTarget.value || undefined }, key(t().id, 'when'))}
              />
            </label>
            <Index each={t().ops ?? []}>
              {(op, oi) => (
                <div class="op">
                  <Select
                    label="Op"
                    value={op().op}
                    options={OP_NAMES.map((n) => {
                      const off = p.onRelation && BOX_OPS.has(n);
                      return { value: n, label: off ? `${n} (on a box)` : n, disabled: off };
                    })}
                    onChange={(v) => {
                      const ops = [...(t().ops ?? [])];
                      ops[oi] = exampleOp(v as OpName);
                      updateOps(i, ops);
                    }}
                  />
                  <button
                    class="icon-btn danger"
                    title="Remove op"
                    onClick={() => updateOps(i, (t().ops ?? []).filter((_, j) => j !== oi))}
                  >✕</button>
                  <Show when={op().args !== undefined || OP_EXAMPLES[op().op] !== undefined}>
                    <JsonField
                      label="args"
                      rows={2}
                      value={op().args}
                      onCommit={(v) => {
                        const ops = [...(t().ops ?? [])];
                        ops[oi] = v === undefined ? { op: op().op } : { op: op().op, args: v as Record<string, unknown> };
                        updateOps(i, ops);
                      }}
                    />
                  </Show>
                </div>
              )}
            </Index>
            <Show when={!t().ops?.length && !t().script}>
              <p class="muted small transform-empty">Add an op or a script: a board file cannot hold an empty transform.</p>
            </Show>
            <button
              class="text-btn"
              disabled={(t().ops?.length ?? 0) >= MAX_OPS}
              onClick={() => updateOps(i, [...(t().ops ?? []), exampleOp('log')])}
            >
              + op
            </button>
            <details class="script" open={!!t().script}>
              <summary>Script</summary>
              <textarea
                class="mono"
                rows={5}
                spellcheck={false}
                maxLength={MAX_SCRIPT}
                placeholder={'// (packet, ctx) => packet\npacket.headers["x-custom"] = "1";\nreturn packet;'}
                value={t().script ?? ''}
                onInput={(e) => update(i, { script: e.currentTarget.value || undefined }, key(t().id, 'script'))}
              />
              <p class="muted small">Runs only in the simulation worker: no DOM, no app access. One that hangs is stopped and shown as timed out.</p>
            </details>
          </div>
        )}
      </Index>
    </section>
  );
}
