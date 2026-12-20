// Where a transform is attached. "Transformations anywhere" is exactly these
// four: the whole board, any element at any level, any relation, a workflow.
export type Scope =
  | { kind: 'board' }
  | { kind: 'element'; id: string }
  | { kind: 'relation'; id: string }
  | { kind: 'workflow'; id: string };

export function scopeKey(s: Scope): string {
  return s.kind === 'board' ? 'board' : `${s.kind}:${s.id}`;
}

export function sameScope(a: Scope, b: Scope): boolean {
  return scopeKey(a) === scopeKey(b);
}
