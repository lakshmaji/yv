// What the diagram and the inspector do to a box beyond a plain edit.
import { batch } from 'solid-js';
import { copyBox } from '../model/duplicate';
import { childrenOf, hasChildren, isUnder, parentOf } from '../model/hierarchy';
import { copySpot } from '../render/drop';
import type { BoardStore } from '../store';

/** Copies the drawn version into a new one, ready to revise. */
export function newVersion(s: BoardStore, id: string) {
  if (!s.edit({ type: 'newVersion', id })) return;
  batch(() => {
    s.setSelection({ kind: 'element', id });
    s.setMode('edit');
  });
}

/** Copies a box beside itself, ready to be named. */
export function duplicate(s: BoardStore, id: string) {
  const b = s.board();
  if (!b) return;
  const h = s.hierarchy();
  const copy = copyBox(b, id, copySpot(childrenOf(h, parentOf(h, id)), id));
  if (!s.edit({ type: 'addElements', elements: copy.elements, relations: copy.relations })) return;
  batch(() => {
    s.setSelection({ kind: 'element', id: copy.id });
    s.setMode('edit');
  });
  s.reveal(copy.id);
  // Once the inspector shows the copy.
  queueMicrotask(() => {
    const name = document.querySelector<HTMLInputElement>('.inspector [data-element-name]');
    name?.focus();
    name?.select();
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
  const always = [
    { label: 'New version', onPick: () => newVersion(s, id) },
    { label: 'Duplicate', onPick: () => duplicate(s, id) },
  ];
  if (!hasChildren(s.hierarchy(), id)) return always;
  return [{ label: s.expanded().has(id) ? 'Collapse' : 'Expand', onPick: () => s.toggleExpanded(id) }, ...always];
}
