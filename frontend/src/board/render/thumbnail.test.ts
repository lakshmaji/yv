import { describe, expect, it } from 'vitest';
import type { Board, BoardElement, BoardRelation } from '../../types';
import { fixtureBoard } from '../model/fixtures';
import { thumbnail, type Thumbnail } from './thumbnail';

const board = (elements: BoardElement[], relations: BoardRelation[] = [], extra: Partial<Board> = {}): Board => ({
  id: 'b', name: 'B', version: 1, elements, relations, ...extra,
});
const box = (id: string, x: number, y: number, extra: Partial<BoardElement> = {}): BoardElement => ({
  id, level: 'context', name: id, x, y, w: 200, h: 80, ...extra,
});

describe('thumbnail', () => {
  const cases: { name: string; board: Board; want: Thumbnail | null }[] = [
    { name: 'a board with nothing on it has no picture', board: board([]), want: null },
    {
      name: 'one box, with room round it',
      board: board([box('a', 100, 200)]),
      want: { viewBox: '76 176 248 128', boxes: [{ id: 'a', rect: { x: 100, y: 200, w: 200, h: 80 } }], lines: [] },
    },
    {
      name: 'a box keeps its kind and its own colours',
      board: board([box('a', 0, 0, { catalogId: 'aws.rds', fill: '#112233', stroke: '#445566' })]),
      want: {
        viewBox: '-24 -24 248 128',
        boxes: [{ id: 'a', rect: { x: 0, y: 0, w: 200, h: 80 }, kind: 'db', colors: { fill: '#112233', stroke: '#445566' } }],
        lines: [],
      },
    },
    {
      name: 'an arrow is a line in its colour, box edge to box edge',
      board: board([box('a', 0, 0), box('b', 400, 0)], [{ id: 'r', from: 'a', to: 'b', protocol: 'http', color: '#ff0000' }]),
      want: {
        viewBox: '-24 -24 648 128',
        boxes: [{ id: 'a', rect: { x: 0, y: 0, w: 200, h: 80 } }, { id: 'b', rect: { x: 400, y: 0, w: 200, h: 80 } }],
        lines: [{ key: 'a->b', points: '200,40 400,40', color: '#ff0000' }],
      },
    },
  ];
  it.each(cases)('$name', ({ board: b, want }) => {
    expect(thumbnail(b)).toEqual(want);
  });

  it('draws the top level only', () => {
    expect(thumbnail(fixtureBoard())?.boxes.map((b) => b.id)).toEqual(['web', 'shop', 'idp']);
  });
});
