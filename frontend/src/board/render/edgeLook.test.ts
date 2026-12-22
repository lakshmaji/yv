import { describe, expect, it } from 'vitest';
import type { BoardRelation } from '../../types';
import { edgeLook } from './edgeLook';

describe('edgeLook', () => {
  const r = (x: Partial<BoardRelation> = {}): BoardRelation => ({ id: 'r', from: 'a', to: 'b', ...x });
  const cases: { name: string; rels: BoardRelation[]; async?: boolean; want: object }[] = [
    { name: 'nothing set: thin, solid, a triangle at the end', rels: [r()], want: { width: 'thin', dash: 'solid', start: 'none', end: 'triangle' } },
    { name: 'async: dashed', rels: [r()], async: true, want: { dash: 'dashed' } },
    { name: 'its own style beats async', rels: [r({ strokeStyle: 'solid' })], async: true, want: { dash: 'solid' } },
    { name: 'its own choices', rels: [r({ strokeWidth: 'extra', strokeStyle: 'dotted', startHead: 'dot', endHead: 'bar' })], want: { width: 'extra', dash: 'dotted', start: 'dot', end: 'bar' } },
    { name: 'rolled up and agreeing', rels: [r({ strokeWidth: 'bold' }), r({ id: 's', strokeWidth: 'bold' })], want: { width: 'bold' } },
    { name: 'rolled up and disagreeing: the default', rels: [r({ strokeWidth: 'bold' }), r({ id: 's' })], want: { width: 'thin' } },
  ];
  it.each(cases)('$name', ({ rels, async, want }) => expect(edgeLook(rels, !!async)).toMatchObject(want));
});
