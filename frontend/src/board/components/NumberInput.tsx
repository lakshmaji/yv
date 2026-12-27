// A number field over a stored number. The text is rewritten only when it no
// longer reads as that number: WebKit moves the caret to the start of a number
// field whose text changes under it, so "0.5" came out as "50".
import { createEffect } from 'solid-js';

export default function NumberInput(p: {
  value: number;
  /** A number the field now reads as. Not called while it is half typed. */
  onNumber: (n: number) => void;
  min?: string;
}) {
  let el!: HTMLInputElement;
  createEffect(() => {
    const v = p.value;
    if (el.value === '' || el.valueAsNumber !== v) el.value = String(v);
  });
  return (
    <input
      type="number"
      min={p.min}
      ref={el}
      onInput={() => el.value !== '' && p.onNumber(Number(el.value))}
      // Left half typed, or refused: show what is stored.
      onBlur={() => (el.value = String(p.value))}
    />
  );
}
