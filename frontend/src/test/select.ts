// Drives components/Select as a user does: open it, press an option.
import { fireEvent } from '@solidjs/testing-library';

export function pick(trigger: Element, value: string): void {
  fireEvent.click(trigger);
  const option = document.querySelector(`[role="option"][data-value="${value}"]`);
  if (!option) throw new Error(`no option "${value}"`);
  fireEvent.click(option);
}
