import { createSignal, For, Show } from 'solid-js';
import { useBoard } from './context';

export default function BoardList() {
  const s = useBoard();
  const [naming, setNaming] = createSignal(false);
  const [name, setName] = createSignal('');
  const [confirming, setConfirming] = createSignal<string | null>(null);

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
              <button class="board-item" onClick={() => void s.open(b.id)} title={b.description}>
                <span class="board-item-name">{b.name}</span>
                <span class="board-item-meta">{b.elementCount}</span>
              </button>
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
