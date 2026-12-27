// What the diagram and the inspector do to a box beyond a plain edit.
import { batch } from 'solid-js';
import { hasChildren, isUnder } from '../model/hierarchy';
import type { BoardStore } from '../store';

/** Copies the drawn version into a new one, ready to revise. */
export function newVersion(s: BoardStore, id: string) {
  if (!s.edit({ type: 'newVersion', id })) return;
  batch(() => {
    s.setSelection({ kind: 'element', id });
    s.setMode('edit');
  });
}

/** Draws another version. Whoever was looking inside the box stays inside it. */
export function switchVersion(s: BoardStore, id: string, name: string) {
  const focus = s.focus();
  const inside = focus !== null && (focus === id || isUnder(s.hierarchy(), focus, id));
  // The edit lets go of a focus it removed; the box itself is still there.
  if (s.edit({ type: 'switchVersion', id, name }) && inside && s.focus() === null) s.focusTo(id);
}

/** The levels view's right-click menu on a box. */
export function boxMenu(s: BoardStore, id: string) {
  const version = { label: 'New version', onPick: () => newVersion(s, id) };
  if (!hasChildren(s.hierarchy(), id)) return [version];
  return [{ label: s.expanded().has(id) ? 'Collapse' : 'Expand', onPick: () => s.toggleExpanded(id) }, version];
}
