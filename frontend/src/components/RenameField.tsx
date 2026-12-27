// A name edited where it is shown: Enter or leaving the field saves it,
// Escape keeps the old one, and an emptied field does too.
export default function RenameField(p: {
  name: string;
  label: string;
  class: string;
  maxLength?: number;
  onDone: (next: string | null) => void;
}) {
  let done = false;
  const finish = (value: string | null) => {
    if (done) return; // Enter already saved; this is the blur that follows
    done = true;
    const next = value?.trim();
    p.onDone(next && next !== p.name ? next : null);
  };
  return (
    <input
      class={p.class}
      aria-label={p.label}
      value={p.name}
      maxLength={p.maxLength}
      ref={(el) => queueMicrotask(() => { el.focus(); el.select(); })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(e.currentTarget.value);
        if (e.key !== 'Escape') return;
        // Handled: it must not also close a dialog or restore a terminal.
        e.preventDefault();
        finish(null);
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}
