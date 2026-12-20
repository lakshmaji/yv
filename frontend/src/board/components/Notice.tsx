import { For, Show } from 'solid-js';
import { useBoard } from './context';

export default function Notice() {
  const s = useBoard();
  return (
    <Show when={s.notice()}>
      {(n) => (
        <div class="board-notice" classList={{ error: n().kind === 'error' }} role={n().kind === 'error' ? 'alert' : 'status'}>
          <span>{n().text}</span>
          <Show when={n().details?.length}>
            <ul>
              <For each={n().details}>{(d) => <li>{d}</li>}</For>
            </ul>
          </Show>
          <button class="icon-btn" aria-label="Dismiss" onClick={() => s.setNotice(null)}>✕</button>
        </div>
      )}
    </Show>
  );
}
