// Makes or changes one of the user's own palette components: what it is
// called, what kind of thing it is, its icon, and the behaviour a box starts
// with when placed. Go checks and stores it; nothing here is trusted.
//
// Changing a component changes what the next placed box gets. Boxes already
// on a board keep the transforms they were given — they were copied, so the
// board file says everything it does.
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import type { C4Level, CustomComponent, Transform } from '../../types';
import { customComponents, defaultBadge, slugFor } from '../catalog/custom';
import { COMPONENT_KINDS } from '../catalog/types';
import { newId } from '../model/ids';
import { useBoard } from './context';
import { TransformList } from './TransformEditor';
import DesignEditor from './DesignEditor';
import NumberInput from './NumberInput';
import DiscardConfirm from '../../components/modals/DiscardConfirm';
import { createDiscardGuard } from '../../lib/discardGuard';
import { appMode } from '../../store';
import type { Design } from '../design/doc';
import { designDataUrl } from '../design/svg';

const LEVELS: C4Level[] = ['context', 'container', 'component', 'code'];

export const blankComponent = (): CustomComponent => ({ id: '', label: '', kind: 'service', level: 'container' });

export default function ComponentEditor(p: { initial: CustomComponent; onClose: () => void }) {
  const s = useBoard();
  const isNew = !p.initial.id;
  const [c, setC] = createSignal<CustomComponent>(structuredClone(p.initial));
  const [protocols, setProtocols] = createSignal((p.initial.protocols ?? []).join(', '));
  const [errors, setErrors] = createSignal<string[]>([]);
  const [busy, setBusy] = createSignal(false);
  const [usage, setUsage] = createSignal<{ name: string; count: number }[] | null>(null);
  const [drawing, setDrawing] = createSignal<Design | null>(null);
  const designOf = () => (c().design ? s.designs().find((d) => d.id === c().design) : undefined);
  /** What the component will look like: its design, its upload, or nothing. */
  const pictureUrl = () => {
    const d = designOf();
    return d ? designDataUrl(d.doc) : c().design ? undefined : c().iconUrl;
  };
  const patch = (x: Partial<CustomComponent>) => setC((prev) => ({ ...prev, ...x }));

  const categories = () =>
    [...new Set(customComponents().map((x) => x.category).filter((x): x is string => !!x))].sort();

  const form = () => JSON.stringify([c(), protocols()]);
  const loaded = form();
  // Hidden behind the Commands tab, or under the drawing dialog, it is not what
  // Escape is for.
  const guard = createDiscardGuard(() => appMode() === 'board' && !drawing(), () => form() !== loaded);
  const close = () => {
    if (guard.mayClose()) p.onClose();
  };

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      // Behind another tab the keys are that tab's, and with nothing to ask
      // about an Escape would drop what was typed here. The drawing dialog on
      // top of this one owns the keyboard while it is open; an Escape already
      // taken (the app's, asking) is not handled twice.
      if (appMode() !== 'board' || drawing() || e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    onCleanup(() => window.removeEventListener('keydown', onKey));
  });

  const pickIcon = async () => {
    const r = await s.pickComponentIcon();
    if (r.error) setErrors([r.error]);
    else if (r.icon) {
      setErrors([]);
      // A picture or a design, never both: Go refuses a component with both.
      patch({ icon: r.icon, iconUrl: r.url, design: undefined });
    }
  };

  const save = async () => {
    const cur = c();
    const label = cur.label.trim();
    const taken = new Set(customComponents().map((x) => x.id));
    const out: CustomComponent = {
      ...cur,
      id: isNew ? slugFor(label, taken) : cur.id,
      label,
      badge: cur.badge?.trim() || undefined,
      category: cur.category?.trim() || undefined,
      description: cur.description?.trim() || undefined,
      protocols: protocols().split(/[\s,]+/).filter(Boolean).map((x) => x.toLowerCase()),
      defaults: cur.defaults?.length ? cur.defaults : undefined,
    };
    if (!out.protocols!.length) delete out.protocols;
    setBusy(true);
    try {
      const errs = await s.saveComponent(out);
      if (errs.length) setErrors(errs);
      else p.onClose();
    } finally {
      setBusy(false);
    }
  };

  const askDelete = async () => setUsage(await s.componentUsage(c().id));
  const confirmDelete = async () => {
    const err = await s.deleteComponent(c().id);
    if (err) setErrors([err]);
    else p.onClose();
  };

  const defaults = () => c().defaults ?? [];
  const setDefaults = (next: Transform[]) => patch({ defaults: next });

  return (
    <div
      class="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div class="modal-box component-editor" role="dialog" aria-label={isNew ? 'New component' : `Edit ${p.initial.label}`}>
        <div class="modal-title">{isNew ? 'New component' : `Edit ${p.initial.label}`}</div>

        <div class="ce-top">
          <div class="ce-icon">
            <Show when={pictureUrl()} fallback={<span class="node-badge badge-lg" data-kind={c().kind}>{c().badge || defaultBadge(c().label)}</span>}>
              {(url) => <img class="glyph glyph-lg" src={url()} alt="" />}
            </Show>
            <button class="text-btn" onClick={() => void pickIcon()}>{c().icon ? 'Change image…' : 'Choose image…'}</button>
            <button class="text-btn" onClick={() => setDrawing(designOf() ?? s.draftDesign())}>{designOf() ? 'Edit drawing…' : 'Draw…'}</button>
            <Show when={s.designs().length}>
              <select
                aria-label="Use a design"
                value={c().design ?? ''}
                onChange={(e) => {
                  const id = e.currentTarget.value;
                  patch(id ? { design: id, icon: undefined, iconUrl: undefined } : { design: undefined });
                }}
              >
                <option value="">No design</option>
                <For each={s.designs()}>{(d) => <option value={d.id}>{d.name}</option>}</For>
              </select>
            </Show>
            <Show when={c().icon || c().design}>
              <button class="text-btn" onClick={() => patch({ icon: undefined, iconUrl: undefined, design: undefined })}>Remove picture</button>
            </Show>
            <p class="muted small">Draw one, or upload SVG, PNG, JPEG or WebP up to 512 KB. Kept on this computer.</p>
          </div>
          <div class="ce-fields">
            <label class="field">
              <span class="field-label">Name</span>
              <input maxLength={64} value={c().label} placeholder="Billing API" onInput={(e) => patch({ label: e.currentTarget.value })} />
            </label>
            <div class="ce-row">
              <label class="field">
                <span class="field-label">Kind</span>
                <select value={c().kind} onChange={(e) => patch({ kind: e.currentTarget.value })}>
                  <For each={COMPONENT_KINDS}>{(k) => <option value={k}>{k}</option>}</For>
                </select>
              </label>
              <label class="field">
                <span class="field-label">Usual level</span>
                <select value={c().level} onChange={(e) => patch({ level: e.currentTarget.value as C4Level })}>
                  <For each={LEVELS}>{(l) => <option value={l}>{l}</option>}</For>
                </select>
              </label>
            </div>
            <div class="ce-row">
              <label class="field">
                <span class="field-label">Palette group</span>
                <input list="ce-categories" value={c().category ?? ''} placeholder="Components" onInput={(e) => patch({ category: e.currentTarget.value })} />
                <datalist id="ce-categories">
                  <For each={categories()}>{(x) => <option value={x} />}</For>
                </datalist>
              </label>
              <label class="field">
                <span class="field-label">Badge</span>
                <input maxLength={4} value={c().badge ?? ''} placeholder={defaultBadge(c().label)} onInput={(e) => patch({ badge: e.currentTarget.value })} />
              </label>
            </div>
            <div class="ce-row">
              <label class="field">
                <span class="field-label">Latency (ms)</span>
                <NumberInput min="0" empty={0} value={c().latencyMs ?? 0} onNumber={(n) => patch({ latencyMs: n })} />
              </label>
              <label class="field">
                <span class="field-label">Protocols</span>
                <input value={protocols()} placeholder="http, grpc" onInput={(e) => setProtocols(e.currentTarget.value)} />
              </label>
            </div>
            <label class="field ce-check">
              <input type="checkbox" checked={!!c().holds} onChange={(e) => patch({ holds: e.currentTarget.checked || undefined })} />
              <span>Usually holds other boxes (a cluster, a network)</span>
            </label>
            <label class="field">
              <span class="field-label">Description</span>
              <textarea rows={3} value={c().description ?? ''} onInput={(e) => patch({ description: e.currentTarget.value })} />
            </label>
          </div>
        </div>

        <TransformList
          title="Behaviour when placed"
          list={defaults()}
          onChange={(next) => setDefaults(next)}
          newId={() => newId('default', new Set(defaults().map((t) => t.id)))}
        />
        <Show when={!isNew}>
          <p class="muted small">Boxes already placed keep the behaviour they were given; changes apply to the next one you place.</p>
        </Show>

        <Show when={errors().length}>
          <ul class="ce-errors" role="alert">
            <For each={errors()}>{(e) => <li>{e}</li>}</For>
          </ul>
        </Show>

        <Show when={usage()}>
          {(u) => (
            <div class="ce-confirm" role="alert">
              <Show when={u().length} fallback={<p>Delete “{p.initial.label}”? No board uses it.</p>}>
                <p>
                  Delete “{p.initial.label}”? These boxes stay and keep their behaviour, but lose its icon and show
                  as plain boxes:
                </p>
                <ul>
                  <For each={u()}>{(r) => <li>{r.name}: {r.count} {r.count === 1 ? 'box' : 'boxes'}</li>}</For>
                </ul>
              </Show>
              <div class="ce-confirm-actions">
                <button class="btn-cancel" onClick={() => setUsage(null)}>Keep it</button>
                <button class="btn-danger" onClick={() => void confirmDelete()}>Delete</button>
              </div>
            </div>
          )}
        </Show>

        <Show when={drawing()} keyed>
          {(d) => (
            <DesignEditor
              design={d}
              onClose={() => setDrawing(null)}
              onSaved={(id) => patch({ design: id, icon: undefined, iconUrl: undefined })}
            />
          )}
        </Show>

        <DiscardConfirm guard={guard} onDiscard={p.onClose} />

        <div class="modal-footer">
          <Show when={!isNew && !usage()}>
            <button class="btn-danger" onClick={() => void askDelete()}>Delete…</button>
          </Show>
          <button class="btn-cancel" onClick={p.onClose}>Cancel</button>
          <button class="btn-primary" data-save disabled={busy() || !c().label.trim()} onClick={() => void save()}>
            {isNew ? 'Add to palette' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
