// What to call a copy, or a second of the same name.
import { MAX_FIELD } from './limits';

/** name, or name numbered from 2 until it is not taken. */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  let next = name;
  for (let n = 2; taken.has(next); n++) next = `${name} ${n}`;
  return next;
}

/** What a copy of `of` is called: short enough, numbered, to stay what a board file holds. */
export const copyName = (of: string, taken: ReadonlySet<string>): string =>
  freeName(`${[...of].slice(0, MAX_FIELD - 12).join('')} (copy)`, taken);
