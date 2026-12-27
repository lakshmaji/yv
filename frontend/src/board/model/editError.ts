/** An edit the board does not allow; the store shows its message. */
export class EditError extends Error {}

export function must(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new EditError(msg);
}
