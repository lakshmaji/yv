// The right-hand panel: properties of whatever is selected, and its
// transforms. With nothing selected it shows the board itself.
import { createMemo, For, Match, Show, Switch } from 'solid-js';
import type { C4Level, Workflow } from '../../types';
import { getEntry } from '../catalog/registry';
import { hasChildren, LEVELS, pathTo } from '../model/hierarchy';
import { newId } from '../model/ids';
import { MAX_DESCRIPTION, MAX_FIELD, MAX_PROTOCOL } from '../model/limits';
import { groupName, protocolName, rollUp } from '../model/relations';
import { takenIds } from '../model/versions';
import { pickerValue, relationColor } from '../render/colors';
import { elementTransforms } from '../transform/resolve';
import { duplicate } from './boxActions';
import { useBoard } from './context';
import DeleteButton from './DeleteButton';
import Glyph from './Glyph';
import JsonField from './JsonField';
import NameInput from './NameInput';
import NumberInput from './NumberInput';
import { pickerSession } from './pickerSession';
import TransformEditor from './TransformEditor';
import VersionsSection from './VersionsSection';

function ElementInspector(p: { id: string }) {
  const s = useBoard();
  const el = () => s.hierarchy().byId.get(p.id);
  const key = (f: string) => `el:${p.id}:${f}`;
  const inherited = createMemo(() => {
    const b = s.board();
    if (!b || !el()) return [];
    return elementTransforms(b, s.hierarchy(), p.id).filter((r) => !(r.scope.kind === 'element' && r.scope.id === p.id));
  });
  const relations = () => (s.board()?.relations ?? []).filter((r) => r.from === p.id || r.to === p.id);
  const name = (id: string) => s.hierarchy().byId.get(id)?.name ?? id;

  const addWorkflow = () => {
    const b = s.board();
    if (!b) return;
    const id = newId('workflow', takenIds(b).workflows);
    const wf: Workflow = {
      id, name: `From ${el()!.name}`, entry: p.id, seed: 1,
      request: { kind: 'request', protocol: 'https', headers: { authorization: 'Bearer token' }, body: { hello: 'world' } },
    };
    if (s.edit({ type: 'addWorkflow', workflow: wf })) s.setSelection({ kind: 'workflow', id });
  };

  return (
    <Show when={el()}>
      {(e) => (
        <div class="inspector-body">
          <div class="inspector-kicker">
            <span class="inspector-glyph" data-kind={getEntry(e().catalogId)?.kind}><Glyph entry={getEntry(e().catalogId)} fallback="—" /></span>
            <span class="inspector-level" data-level={e().level}>{e().level}</span>
            {getEntry(e().catalogId)?.label ?? 'Custom element'} · {pathTo(s.hierarchy(), p.id).map((x) => x.name).join(' › ')}
          </div>
          <Show when={p.id} keyed>{(id) => <VersionsSection id={id} />}</Show>
          <label class="field"><span class="field-label">Name</span>
            <NameInput data-element-name="" value={e().name} onName={(name) => s.edit({ type: 'updateElement', id: p.id, patch: { name } }, key('name'))} />
          </label>
          <label class="field"><span class="field-label">Technology</span>
            <input value={e().technology ?? ''} maxLength={MAX_FIELD} onInput={(ev) => s.edit({ type: 'updateElement', id: p.id, patch: { technology: ev.currentTarget.value || undefined } }, key('tech'))} />
          </label>
          <label class="field"><span class="field-label">Description</span>
            <textarea rows={3} value={e().description ?? ''} maxLength={MAX_DESCRIPTION} onInput={(ev) => s.edit({ type: 'updateElement', id: p.id, patch: { description: ev.currentTarget.value || undefined } }, key('desc'))} />
          </label>
          <label class="field"><span class="field-label">C4 level</span>
            <select value={e().level} onChange={(ev) => {
              // Refused, the box keeps its level, and the list must say that one.
              if (!s.edit({ type: 'updateElement', id: p.id, patch: { level: ev.currentTarget.value as C4Level } })) ev.currentTarget.value = e().level;
            }}>
              <For each={LEVELS}>{(l) => <option value={l}>{l}</option>}</For>
            </select>
          </label>
          {/* Keyed to the element: the inspector stays mounted, and a draft or
              error left on one element must not carry over to the next. */}
          <Show when={p.id} keyed>{(id) =>
            <JsonField label="Properties (JSON)" rows={2} value={e().props}
              onCommit={(v) => s.edit({ type: 'updateElement', id, patch: { props: v as Record<string, unknown> | undefined } })} />
          }</Show>
          <div class="inspector-actions">
            <Show when={hasChildren(s.hierarchy(), p.id)}>
              <button class="text-btn" onClick={() => s.drill(p.id)}>Open inside ⤵</button>
            </Show>
            <button class="text-btn" onClick={addWorkflow}>+ Workflow starting here</button>
          </div>

          <Show when={p.id} keyed>{(id) => <TransformEditor scope={{ kind: 'element', id }} />}</Show>

          <Show when={inherited().length}>
            <section class="inherited">
              <header class="panel-subhead"><span>Also applied here</span></header>
              <ul>
                <For each={inherited()}>
                  {(r) => (
                    <li>
                      <button class="link" onClick={() => s.setSelection(r.scope.kind === 'board' ? null : r.scope)}>
                        {r.transform.name || r.transform.id}
                      </button>{' '}
                      <span class="muted small">from {r.scope.kind === 'board' ? 'the board' : r.scope.kind === 'element' ? name(r.scope.id) : `workflow ${r.scope.id}`}</span>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          </Show>

          <Show when={relations().length}>
            <section>
              <header class="panel-subhead"><span>Connections</span></header>
              <ul class="rel-list">
                <For each={relations()}>
                  {(r) => (
                    <li>
                      <button class="link" onClick={() => s.setSelection({ kind: 'relation', id: r.id })}>
                        {r.from === p.id ? `→ ${name(r.to)}` : `← ${name(r.from)}`}
                      </button>{' '}
                      <span class="muted small">{r.protocol}{r.mode === 'async' ? ' · async' : ''}</span>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          </Show>

          <div class="inspector-actions">
            <button class="text-btn" onClick={() => duplicate(s, p.id)}>Duplicate</button>
            {/* Keyed, as the others are below: armed on one thing, a delete must
                not follow the selection to another. */}
            <Show when={p.id} keyed>{(id) =>
              <DeleteButton label={hasChildren(s.hierarchy(), id) ? 'Delete with everything inside' : 'Delete'}
                onConfirm={() => s.edit({ type: 'deleteElement', id })} />
            }</Show>
          </div>
        </div>
      )}
    </Show>
  );
}

function RelationInspector(p: { id: string }) {
  const s = useBoard();
  const r = () => s.board()?.relations.find((x) => x.id === p.id);
  const name = (id: string) => s.hierarchy().byId.get(id)?.name ?? id;
  const siblings = createMemo(() => {
    const b = s.board();
    if (!b) return [];
    // As the levels view draws it: a box expanded in place splits its arrows.
    const open = s.view() === 'birdseye' ? undefined : s.expanded();
    const edge = rollUp(s.hierarchy(), b.relations, s.focus(), open).edges.find((e) => e.relationIds.includes(p.id));
    return (edge?.relationIds ?? []).filter((id) => id !== p.id);
  });
  const key = (f: string) => `rel:${p.id}:${f}`;
  const picker = pickerSession();
  const shownColor = (rel: { protocol?: string; color?: string }) => relationColor(rel, s.board()?.edgeColors);
  return (
    <Show when={r()}>
      {(rel) => (
        <div class="inspector-body">
          <div class="inspector-kicker">
            <button class="link" onClick={() => s.setSelection({ kind: 'element', id: rel().from })}>{name(rel().from)}</button>
            {' → '}
            <button class="link" onClick={() => s.setSelection({ kind: 'element', id: rel().to })}>{name(rel().to)}</button>
          </div>
          <label class="field"><span class="field-label">Protocol</span>
            <input value={rel().protocol ?? ''} placeholder="http, grpc, sql, kafka…" maxLength={MAX_PROTOCOL}
              onInput={(e) => s.edit({ type: 'updateRelation', id: p.id, patch: { protocol: protocolName(e.currentTarget.value) } }, key('proto'))} />
          </label>
          <label class="field"><span class="field-label">Mode</span>
            <select value={rel().mode ?? ''} onChange={(e) => s.edit({ type: 'updateRelation', id: p.id, patch: { mode: (e.currentTarget.value || undefined) as '' | 'async' | undefined } })}>
              <option value="">synchronous (waits for a response)</option>
              <option value="async">asynchronous (fire and forget)</option>
            </select>
          </label>
          <label class="field"><span class="field-label">Label</span>
            <input value={rel().label ?? ''} maxLength={MAX_FIELD} onInput={(e) => s.edit({ type: 'updateRelation', id: p.id, patch: { label: e.currentTarget.value || undefined } }, key('label'))} />
          </label>
          <div class="field"><span class="field-label">Colour</span>
            <div class="color-field">
              <input type="color" aria-label="Arrow colour" value={pickerValue(shownColor(rel()))}
                onInput={(e) => s.edit({ type: 'updateRelation', id: p.id, patch: { color: e.currentTarget.value } }, picker.key(key('color')))}
                onChange={picker.end} onClick={picker.end} />
              <span class="muted small">{rel().color ? 'its own colour' : shownColor(rel()) ? `${rel().protocol} colour` : 'no colour'}</span>
              <Show when={rel().color}>
                <button class="link" onClick={() => s.edit({ type: 'updateRelation', id: p.id, patch: { color: undefined } })}>
                  Use the protocol's
                </button>
              </Show>
            </div>
          </div>
          <Show when={rel().route} fallback={
            // A line that stands for several connections has no single route to drag (the scene gives it no edit).
            <Show when={s.view() === 'birdseye' || !siblings().length}
              fallback={<p class="muted small">This line stands for several connections here: open a box, or switch to Bird's-eye, to draw this one your own way.</p>}>
              <p class="muted small">In Edit mode, drag this arrow's line, corners or ends to draw it your own way.</p>
            </Show>
          }>
            <p class="muted small">
              Drawn by hand.{' '}
              <button class="link" onClick={() => s.edit({ type: 'setRoute', id: p.id, route: null })}>Reset route</button>
            </p>
          </Show>
          <label class="field"><span class="field-label">Consumer group</span>
            <input value={rel().group ?? ''} placeholder="none: gets every message"
              onInput={(e) => s.edit({ type: 'updateRelation', id: p.id, patch: { group: groupName(e.currentTarget.value) } }, key('group'))} />
          </label>
          <p class="muted small">
            When the source fans out (NATS, Kafka, SNS…), subscribers sharing a group compete: one of them gets each message.
          </p>
          <Show when={siblings().length}>
            <p class="muted small">
              This line also stands for:{' '}
              <For each={siblings()}>
                {(id) => <button class="link" onClick={() => s.setSelection({ kind: 'relation', id })}>{id} </button>}
              </For>
            </p>
          </Show>
          <Show when={p.id} keyed>{(id) => <TransformEditor scope={{ kind: 'relation', id }} title="Transforms on this connection" />}</Show>
          <Show when={p.id} keyed>{(id) =>
            <DeleteButton label="Delete connection" onConfirm={() => s.edit({ type: 'deleteRelation', id })} />
          }</Show>
        </div>
      )}
    </Show>
  );
}

function WorkflowInspector(p: { id: string }) {
  const s = useBoard();
  const w = () => s.board()?.workflows?.find((x) => x.id === p.id);
  const elements = createMemo(() =>
    (s.board()?.elements ?? []).map((e) => ({ id: e.id, label: pathTo(s.hierarchy(), e.id).map((x) => x.name).join(' › ') }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  const key = (f: string) => `wf:${p.id}:${f}`;
  return (
    <Show when={w()}>
      {(wf) => (
        <div class="inspector-body">
          <label class="field"><span class="field-label">Name</span>
            <NameInput value={wf().name} onName={(name) => s.edit({ type: 'updateWorkflow', id: p.id, patch: { name } }, key('name'))} />
          </label>
          <label class="field"><span class="field-label">Enters at</span>
            {/* Chosen on the options, which any edit of a box makes anew. */}
            <select onChange={(e) => s.edit({ type: 'updateWorkflow', id: p.id, patch: { entry: e.currentTarget.value } })}>
              <For each={elements()}>{(el) => <option value={el.id} selected={el.id === wf().entry}>{el.label}</option>}</For>
            </select>
          </label>
          <label class="field"><span class="field-label">Seed (same seed, same replay)</span>
            {/* Zero is 1, as in a board file, which leaves a zero out. */}
            <NumberInput value={wf().seed ?? 1}
              onNumber={(n) => s.edit({ type: 'updateWorkflow', id: p.id, patch: { seed: n || 1 } }, key('seed'))} />
          </label>
          <Show when={p.id} keyed>{(id) =>
            <JsonField label="Request packet" rows={8} value={wf().request}
              onCommit={(v) => s.edit({ type: 'updateWorkflow', id, patch: { request: (v ?? {}) as Workflow['request'] } })} />
          }</Show>
          <div class="inspector-actions">
            <button class="primary-btn" disabled={s.running()} onClick={() => void s.runWorkflow(p.id)}>▶ Run</button>
          </div>
          <Show when={p.id} keyed>{(id) => <TransformEditor scope={{ kind: 'workflow', id }} title="Transforms for this workflow (every hop)" />}</Show>
          <Show when={p.id} keyed>{(id) =>
            <DeleteButton label="Delete workflow" onConfirm={() => s.edit({ type: 'deleteWorkflow', id })} />
          }</Show>
        </div>
      )}
    </Show>
  );
}

function BoardInspector() {
  const s = useBoard();
  return (
    <Show when={s.board()}>
      {(b) => (
        <div class="inspector-body">
          <label class="field"><span class="field-label">Board name</span>
            <NameInput value={b().name} onName={(name) => s.edit({ type: 'renameBoard', name }, 'board:name')} />
          </label>
          <label class="field"><span class="field-label">Description</span>
            <textarea rows={3} value={b().description ?? ''}
              onInput={(e) => s.edit({ type: 'renameBoard', name: b().name, description: e.currentTarget.value || undefined }, 'board:desc')} />
          </label>
          <p class="muted small">{b().elements.length} elements · {b().relations.length} connections · {b().workflows?.length ?? 0} workflows</p>
          <TransformEditor scope={{ kind: 'board' }} title="Board-wide transforms (every hop)" />
        </div>
      )}
    </Show>
  );
}

export default function Inspector(p: { hidden?: boolean }) {
  const s = useBoard();
  const sel = () => s.selection();
  const title = () => {
    const k = sel()?.kind;
    return k === 'element' ? 'Element' : k === 'relation' ? 'Connection' : k === 'workflow' ? 'Workflow' : 'Board';
  };
  return (
    <aside class="inspector" aria-label="Inspector" hidden={p.hidden}>
      <header class="panel-head">
        <span>{title()}</span>
        <Show when={sel()}>
          <button class="icon-btn" title="Show the board" onClick={() => s.setSelection(null)}>✕</button>
        </Show>
      </header>
      <Switch fallback={<BoardInspector />}>
        <Match when={sel()?.kind === 'element' && sel()}>{(x) => <ElementInspector id={(x() as { id: string }).id} />}</Match>
        <Match when={sel()?.kind === 'relation' && sel()}>{(x) => <RelationInspector id={(x() as { id: string }).id} />}</Match>
        <Match when={sel()?.kind === 'workflow' && sel()}>{(x) => <WorkflowInspector id={(x() as { id: string }).id} />}</Match>
      </Switch>
    </aside>
  );
}
