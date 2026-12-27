// ⌘F searches the view in front when that view has a search of its own, and
// every command otherwise. A view offers its search here; the app's keys ask.
let current: (() => boolean) | undefined;

/** Offers `find`, which says whether it opened; the result withdraws it. */
export function offerFind(find: () => boolean): () => void {
  current = find;
  return () => {
    if (current === find) current = undefined;
  };
}

export const findInView = (): boolean => current?.() ?? false;
