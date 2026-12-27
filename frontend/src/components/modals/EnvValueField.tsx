// A variable's value. One line is an ordinary box; a value with line breaks, a
// private key say, gets one that shows them, since a one-line box drops them.
import { createSignal, Show } from 'solid-js';
import { pasteLines } from '../../lib/envPaste';
import { fitHeight } from '../../lib/fitHeight';

export default function EnvValueField(p: { value: string; hidden: boolean; onInput: (value: string) => void }) {
  // The tall box stays while it is typed in, even down to one line.
  const [typing, setTyping] = createSignal(false);
  // Where the cursor goes in the box a paste swaps in.
  let caret: number | null = null;

  const onPaste = (e: ClipboardEvent & { currentTarget: HTMLInputElement }) => {
    const { value, selectionStart, selectionEnd } = e.currentTarget;
    const pasted = pasteLines(value, selectionStart ?? value.length, selectionEnd ?? value.length, e.clipboardData?.getData('text') ?? '');
    if (!pasted) return;
    e.preventDefault();
    caret = pasted.caret;
    p.onInput(pasted.value);
  };

  return (
    <Show
      when={typing() || p.value.includes('\n')}
      fallback={
        <input
          class="env-var-value"
          type={p.hidden ? 'password' : 'text'}
          placeholder="value"
          value={p.value}
          onInput={(e) => p.onInput(e.currentTarget.value)}
          onPaste={onPaste}
        />
      }
    >
      <textarea
        class="env-var-value"
        classList={{ masked: p.hidden }}
        aria-label="value"
        rows={1}
        spellcheck={false}
        value={p.value}
        ref={(el) => {
          fitHeight(el, () => p.value);
          if (caret === null) return;
          const at = caret;
          caret = null;
          queueMicrotask(() => { el.focus(); el.setSelectionRange(at, at); });
        }}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        onInput={(e) => p.onInput(e.currentTarget.value)}
      />
    </Show>
  );
}
