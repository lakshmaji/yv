// A field over a stored name, which may not be empty.
import { splitProps, type JSX } from 'solid-js';
import { MAX_FIELD } from '../model/limits';

export default function NameInput(
  p: { value: string; onName: (name: string) => void } & Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'value'>,
) {
  const [own, rest] = splitProps(p, ['value', 'onName']);
  return (
    <input
      {...rest}
      value={own.value}
      maxLength={MAX_FIELD}
      // An emptied field waits for what is typed next rather than being
      // refused, and says the stored name again if it is left that way.
      onInput={(e) => e.currentTarget.value.trim() && own.onName(e.currentTarget.value)}
      onBlur={(e) => (e.currentTarget.value = own.value)}
    />
  );
}
