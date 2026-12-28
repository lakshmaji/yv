// A JSON text box that only commits valid JSON. While the user is typing,
// the text is theirs; outside changes (undo, another panel) replace it only
// when the field is not focused. A box belongs to one thing: the caller keys
// it, so what is typed here is never committed to whatever is picked next.
import { createEffect, createMemo, createSignal, on, onCleanup, Show } from 'solid-js';

export interface JsonFieldProps {
  value: unknown;
  onCommit: (v: unknown) => void;
  rows?: number;
  label: string;
  placeholder?: string;
}

const show = (v: unknown) => (v === undefined ? '' : JSON.stringify(v, null, 2));

/** How tall a box grows to show its text before it scrolls. */
const MAX_ROWS = 12;

export default function JsonField(p: JsonFieldProps) {
  const [text, setText] = createSignal(show(p.value));
  const [error, setError] = createSignal<string | null>(null);
  let focused = false;
  // Typed and not yet committed: leaving a box untouched is not an edit.
  let typed = false;

  // A memo, because the getter reruns on any edit to its owner (a rename, a
  // move): only a value that did change may take over what is in the box,
  // and with it the error about what was there.
  const stored = createMemo(() => p.value);
  createEffect(on(stored, (v) => {
    if (focused) return;
    setError(null);
    setText(show(v));
  }, { defer: true }));

  const commit = () => {
    if (!typed) return;
    typed = false;
    const t = text().trim();
    if (t === '') {
      setError(null);
      p.onCommit(undefined);
      return;
    }
    try {
      const v = JSON.parse(t);
      setError(null);
      p.onCommit(v);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // A press on the canvas can change the selection while this has the focus,
  // and WebKit fires no blur for a box that is taken away.
  onCleanup(() => queueMicrotask(commit));

  return (
    <label class="field">
      <span class="field-label">{p.label}</span>
      <textarea
        class="json-field"
        classList={{ invalid: !!error() }}
        rows={Math.max(p.rows ?? 4, Math.min(MAX_ROWS, text().split('\n').length))}
        spellcheck={false}
        placeholder={p.placeholder}
        value={text()}
        onFocus={() => (focused = true)}
        onBlur={() => {
          focused = false;
          commit();
        }}
        onInput={(e) => {
          typed = true;
          setText(e.currentTarget.value);
        }}
      />
      <Show when={error()}>{(e) => <span class="field-error">{e()}</span>}</Show>
    </label>
  );
}
