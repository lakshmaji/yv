// A box's versions in the inspector: which one is drawn and its name, and
// making or deleting one. Mounted once per box (keyed by the caller), so a
// half-typed name stays with its box.
import { For, onCleanup, Show } from 'solid-js';
import { MAX_FIELD } from '../model/limits';
import { MAX_VERSIONS, versionName, versionNames } from '../model/versions';
import { newVersion, switchVersion } from './boxActions';
import { useBoard } from './context';
import DeleteButton from './DeleteButton';

export default function VersionsSection(p: { id: string }) {
  const s = useBoard();
  const id = p.id;
  const boardId = s.board()?.id;
  const el = () => s.hierarchy().byId.get(id);
  const current = () => {
    const e = el();
    return e ? versionName(e) : '';
  };
  const names = () => {
    const e = el();
    return e ? versionNames(e) : [];
  };
  let input!: HTMLInputElement;

  const rename = (name: string) => {
    if (name !== current() && !s.edit({ type: 'renameVersion', id, name })) input.value = current();
  };
  // A press on another box in Edit mode leaves focus here, so the field can
  // go away without ever losing it: what was typed is saved then.
  onCleanup(() => {
    const typed = input.value.trim();
    if (typed === current()) return;
    queueMicrotask(() => {
      if (s.board()?.id === boardId && el()) rename(typed);
    });
  });

  return (
    <section class="versions" aria-label="Versions">
      <header class="panel-subhead">
        <span title="A version holds this box, everything inside it and the connections it makes">Versions</span>
        <button class="text-btn" disabled={names().length >= MAX_VERSIONS} onClick={() => newVersion(s, id)}>+ New version</button>
      </header>
      <Show when={names().length > 1}>
        <label class="field"><span class="field-label">Showing</span>
          <select onChange={(e) => switchVersion(s, id, e.currentTarget.value)}>
            <For each={names()}>{(n) => <option value={n} selected={n === current()}>{n}</option>}</For>
          </select>
        </label>
      </Show>
      <label class="field"><span class="field-label">Version name</span>
        <input
          ref={input}
          value={current()}
          maxLength={MAX_FIELD}
          onChange={() => rename(input.value.trim())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') rename(input.value.trim());
            if (e.key !== 'Escape') return;
            input.value = current();
            input.blur();
          }}
        />
      </label>
      <Show when={names().length > 1}>
        {/* Keyed to the version, so a half-confirmed delete never carries over to another. */}
        <Show when={current()} keyed>
          {(name) => <DeleteButton label={`Delete ${name}`} onConfirm={() => s.edit({ type: 'deleteVersion', id })} />}
        </Show>
      </Show>
    </section>
  );
}
