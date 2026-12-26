// A JSON text box that only commits valid JSON. While the user is typing,
// the text is theirs; outside changes (undo, another panel) replace it only
// when the field is not focused.
import { createEffect, createSignal, on, Show } from 'solid-js';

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

  createEffect(on(() => p.value, (v) => {
    if (!focused) setText(show(v));
  }, { defer: true }));

  const commit = () => {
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
        onInput={(e) => setText(e.currentTarget.value)}
      />
      <Show when={error()}>{(e) => <span class="field-error">{e()}</span>}</Show>
    </label>
  );
}
