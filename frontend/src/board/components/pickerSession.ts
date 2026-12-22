// Undo coalescing for a colour picker. Its input event fires on every step
// of a drag, and that should be one undo step — but only within one use of
// the picker. Keyed on the field alone, a second use straight after the first
// merges into it, and one Undo takes both colours away.

let opened = 0;

export interface PickerSession {
  /** The coalescing key for an input on `field`; the same until the session ends or the field changes. */
  key: (field: string) => string;
  /** The picker was closed, committed or reopened: the next input starts a new undo step. */
  end: () => void;
}

export function pickerSession(): PickerSession {
  let current: { field: string; key: string } | null = null;
  return {
    key: (field) => {
      // Numbered across every picker, so a panel that remounts never reuses a key.
      if (current?.field !== field) current = { field, key: `${field}#${++opened}` };
      return current.key;
    },
    end: () => {
      current = null;
    },
  };
}
