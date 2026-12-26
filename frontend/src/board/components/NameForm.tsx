// The one-field form that names a new project, folder or board.
import { createSignal } from 'solid-js';

export default function NameForm(p: { label: string; onSubmit: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = createSignal('');
  return (
    <form class="board-new" onSubmit={(e) => { e.preventDefault(); if (name().trim()) p.onSubmit(name()); }}>
      <input
        ref={(el) => queueMicrotask(() => el.focus())}
        placeholder={p.label}
        aria-label={p.label}
        value={name()}
        onInput={(e) => setName(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Escape' && p.onCancel()}
      />
    </form>
  );
}
