import { createSignal, For, Show } from 'solid-js';
import { useBoard } from './context';

export default function BoardList() {
  const s = useBoard();
  const [naming, setNaming] = createSignal(false);
  const [name, setName] = createSignal('');
  const [confirming, setConfirming] = createSignal<string | null>(null);
  const [renaming, setRenaming] = createSignal<string | null>(null);

  // The open board's name is live: a rename in the inspector shows here at once.
  const shownName = (b: { id: string; name: string }) => (s.board()?.id === b.id ? s.board()!.name : b.name);

  const finishRename = async (b: { id: string; name: string }, value: string) => {
    if (renaming() !== b.id) return; // Enter already saved; this is the blur that follows
    setRenaming(null);
    // An emptied field cancels rather than erroring: the old name stays.
    if (value.trim() && value.trim() !== shownName(b)) await s.rename(b.id, value);
  };

  const submit = async () => {
    if (!name().trim()) return;
    await s.create(name());
    setName('');
    setNaming(false);
  };

  return (
    <section class="board-list" aria-label="Boards">
      <header class="panel-head">
        <span>Boards</span>
        <span class="panel-actions">
          <button class="icon-btn" title="New board" onClick={() => setNaming(true)}>＋</button>
          <button class="icon-btn" title="Import a board file" onClick={() => void s.importFile()}>⇪</button>
        </span>
      </header>
      <Show when={naming()}>
        <form class="board-new" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input
            autofocus
            placeholder="Board name"
            value={name()}
            onInput={(e) => setName(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Escape' && setNaming(false)}
          />
        </form>
      </Show>
      <ul>
        <For each={s.boards()}>
          {(b) => (
            <li classList={{ active: s.board()?.id === b.id }}>
              <Show
                when={renaming() === b.id}
                fallback={
                  <>
                    <button
                      class="board-item"
                      onClick={() => s.board()?.id !== b.id && void s.open(b.id)}
                      onDblClick={() => setRenaming(b.id)}
                      title={b.description ? `${b.description}\n\nDouble-click to rename` : 'Double-click to rename'}
                    >
                      <span class="board-item-name">{shownName(b)}</span>
                      <span class="board-item-meta">{b.elementCount}</span>
                    </button>
                    <button class="icon-btn board-rename" title="Rename board" aria-label={`Rename ${shownName(b)}`} onClick={() => setRenaming(b.id)}>✎</button>
                  </>
                }
              >
                <input
                  class="board-rename-input"
                  aria-label="New board name"
                  value={shownName(b)}
                  ref={(el) => queueMicrotask(() => { el.focus(); el.select(); })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void finishRename(b, e.currentTarget.value);
                    if (e.key === 'Escape') setRenaming(null);
                  }}
                  onBlur={(e) => void finishRename(b, e.currentTarget.value)}
                />
              </Show>
              <Show
                when={confirming() === b.id}
                fallback={<button class="icon-btn danger" title="Delete board" onClick={() => setConfirming(b.id)}>✕</button>}
              >
                <button class="text-btn danger" onClick={() => { setConfirming(null); void s.remove(b.id); }}>Delete</button>
              </Show>
            </li>
          )}
        </For>
      </ul>
      <Show when={s.boards().length === 0 && !naming()}>
        <div class="board-list-empty">
          <p>No boards yet.</p>
          <button class="primary-btn" onClick={() => void s.createSample('aws')}>Open the AWS sample</button>
          <button class="primary-btn" onClick={() => void s.createSample('chat')}>Open the chat app sample</button>
          <button class="text-btn" onClick={() => setNaming(true)}>Start an empty board</button>
        </div>
      </Show>
      <Show when={s.boards().length > 0}>
        <div class="board-samples">
          <button class="text-btn board-sample" onClick={() => void s.createSample('aws')}>+ AWS sample</button>
          <button class="text-btn board-sample" onClick={() => void s.createSample('chat')}>+ Chat sample</button>
        </div>
      </Show>
    </section>
  );
}
