/** Puts the cursor in the last input matching the selector, once what was just
 *  added is drawn, so typing goes straight into it. */
export function focusLast(root: ParentNode | undefined, selector: string): void {
  queueMicrotask(() => {
    const found = root?.querySelectorAll<HTMLInputElement>(selector);
    const last = found?.[found.length - 1];
    last?.focus();
    last?.select();
  });
}
