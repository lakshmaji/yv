// A delete that asks once more, in place of the button.
import { createSignal, Show } from 'solid-js';

export default function DeleteButton(p: { label: string; onConfirm: () => void }) {
  const [sure, setSure] = createSignal(false);
  return (
    <Show when={sure()} fallback={<button class="text-btn danger" onClick={() => setSure(true)}>{p.label}</button>}>
      <span class="confirm">
        <button class="text-btn danger" onClick={p.onConfirm}>Yes, delete</button>
        <button class="text-btn" onClick={() => setSure(false)}>Cancel</button>
      </span>
    </Show>
  );
}
