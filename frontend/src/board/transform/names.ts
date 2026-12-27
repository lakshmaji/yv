import type { OpName } from '../../types';

/**
 * Every op, at runtime. The Record forces this list to cover OpName exactly:
 * add an op to the union and this stops compiling until it is listed here.
 * internal/board/validate.go's Ops is pinned to the same list by a Go test.
 */
const opSet: Record<OpName, true> = {
  setHeader: true, removeHeader: true, setField: true, removeField: true, setMeta: true,
  authCheck: true, cacheLookup: true, route: true, fanOut: true, enqueue: true, delay: true,
  fail: true, respond: true, rateLimit: true, skip: true, log: true,
};

export const OP_NAMES = Object.keys(opSet) as OpName[];

/** Ops that decide what a box does next. On a relation they do nothing. */
export const BOX_OPS: ReadonlySet<OpName> = new Set(['route', 'fanOut', 'enqueue', 'respond']);

export function isOpName(s: string): s is OpName {
  return Object.prototype.hasOwnProperty.call(opSet, s);
}
