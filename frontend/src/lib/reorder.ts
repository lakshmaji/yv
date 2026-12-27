// Reordering a list by dragging one item of it.

/** The list with the item at `from` moved to `to`; the same list if nothing moves. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || from === to) return list;
  const next = list.filter((_, i) => i !== from);
  next.splice(to, 0, list[from]);
  return next;
}

/** Where something held at `y` goes among the others: after every one whose
 *  middle is above it. */
export function slotAt(middles: number[], y: number): number {
  return middles.filter((m) => m < y).length;
}
