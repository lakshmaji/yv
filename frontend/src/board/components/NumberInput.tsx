// A number field over a stored number. The text is rewritten only when it no
// longer reads as that number: WebKit moves the caret to the start of a number
// field whose text changes under it, so "0.5" came out as "50".
import { createEffect } from 'solid-js';

export default function NumberInput(p: {
  value: number;
  /** A number the field now reads as. Not called while it is half typed. */
  onNumber: (n: number) => void;
  /** What an emptied field means. Without one, emptying it changes nothing. */
  empty?: number;
  min?: string;
}) {
  let el!: HTMLInputElement;
  // A half-typed number has no text to read either, and means none.
  const reads = () => (el.value !== '' ? el.valueAsNumber : el.validity.badInput ? undefined : p.empty);
  let shown = false;
  createEffect(() => {
    const v = p.value;
    // At first the field is empty, whatever an emptied one means.
    if (!shown || reads() !== v) el.value = String(v);
    shown = true;
  });
  return (
    <input
      type="number"
      min={p.min}
      ref={el}
      onInput={() => {
        const n = reads();
        if (n !== undefined) p.onNumber(n);
      }}
      // Left half typed, or refused: show what is stored.
      onBlur={() => (el.value = String(p.value))}
    />
  );
}
