// Which secret values the environment editor shows, keyed "envId:row".

/** Removing a row moves the ones below it up, and their flags with them; a
 *  flag left behind would unmask whichever secret slid into its place. */
export function revealedAfterRemoving(revealed: ReadonlySet<string>, envId: string, index: number): Set<string> {
  const next = new Set<string>();
  for (const key of revealed) {
    const at = key.lastIndexOf(':');
    const env = key.slice(0, at);
    const row = Number(key.slice(at + 1));
    if (env !== envId || row < index) next.add(key);
    else if (row > index) next.add(`${env}:${row - 1}`);
  }
  return next;
}
