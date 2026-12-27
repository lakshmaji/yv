import { describe, expect, it } from 'vitest';
import type { Folder } from '../db/folders';
import {
  boardsIn, childFolders, contentsLabel, contentsOf, copyName, destinations, folderDestinations, folderPath, freeName,
  planFolderCopy, subtree, type Filed,
} from './tree';

// pay ─┬─ checkout ── retries
//      └─ refunds
// shop
const folders: Folder[] = [
  { id: 'pay', parentId: null, name: 'Payments' },
  { id: 'checkout', parentId: 'pay', name: 'checkout' },
  { id: 'retries', parentId: 'checkout', name: 'retries' },
  { id: 'refunds', parentId: 'pay', name: 'refunds' },
  { id: 'shop', parentId: null, name: 'Shop' },
];
const boards: Filed[] = [
  { id: 'b1', name: 'Overview', folderId: 'pay' },
  { id: 'b2', name: 'Checkout flow', folderId: 'checkout' },
  { id: 'b3', name: 'Backoff', folderId: 'retries' },
  { id: 'b4', name: 'Shop', folderId: 'shop' },
  { id: 'b5', name: 'Loose', folderId: null },
];
const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);

describe('childFolders and boardsIn', () => {
  const cases: { name: string; at: string | null; folders: string[]; boards: string[] }[] = [
    { name: 'home holds the projects', at: null, folders: ['pay', 'shop'], boards: ['b5'] },
    { name: 'a project holds its folders and boards', at: 'pay', folders: ['checkout', 'refunds'], boards: ['b1'] },
    { name: 'an empty folder', at: 'refunds', folders: [], boards: [] },
  ];
  it.each(cases)('$name', ({ at, folders: f, boards: b }) => {
    expect(ids(childFolders(folders, at))).toEqual(f);
    expect(ids(boardsIn(boards, at))).toEqual(b);
  });
});

describe('folderPath', () => {
  const cases: { name: string; id: string | null; want: string[] }[] = [
    { name: 'home is no folder', id: null, want: [] },
    { name: 'a project is its own path', id: 'shop', want: ['shop'] },
    { name: 'a sub-folder runs from its project down', id: 'retries', want: ['pay', 'checkout', 'retries'] },
    { name: 'a folder that is gone', id: 'nope', want: [] },
  ];
  it.each(cases)('$name', ({ id, want }) => {
    expect(ids(folderPath(folders, id))).toEqual(want);
  });

  it('ends on a parent cycle rather than looping', () => {
    const loop: Folder[] = [{ id: 'a', parentId: 'b', name: 'a' }, { id: 'b', parentId: 'a', name: 'b' }];
    expect(ids(folderPath(loop, 'a'))).toEqual(['b', 'a']);
    expect(ids(subtree(loop, 'a'))).toEqual(['a', 'b']);
  });
});

describe('subtree and contentsOf', () => {
  const cases: { name: string; id: string; tree: string[]; contents: { folders: number; boards: number } }[] = [
    { name: 'a project with everything below it', id: 'pay', tree: ['pay', 'checkout', 'refunds', 'retries'], contents: { folders: 3, boards: 3 } },
    { name: 'a sub-folder', id: 'checkout', tree: ['checkout', 'retries'], contents: { folders: 1, boards: 2 } },
    { name: 'an empty folder', id: 'refunds', tree: ['refunds'], contents: { folders: 0, boards: 0 } },
    { name: 'a folder that is gone', id: 'nope', tree: [], contents: { folders: 0, boards: 0 } },
  ];
  it.each(cases)('$name', ({ id, tree, contents }) => {
    expect(ids(subtree(folders, id))).toEqual(tree);
    expect(contentsOf(folders, boards, id)).toEqual(contents);
  });
});

describe('contentsLabel', () => {
  const cases: { name: string; folders: number; boards: number; want: string }[] = [
    { name: 'neither', folders: 0, boards: 0, want: 'nothing' },
    { name: 'one board', folders: 0, boards: 1, want: '1 board' },
    { name: 'folders only', folders: 2, boards: 0, want: '2 folders' },
    { name: 'both', folders: 1, boards: 3, want: '1 folder and 3 boards' },
  ];
  it.each(cases)('$name', ({ folders: f, boards: b, want }) => {
    expect(contentsLabel({ folders: f, boards: b })).toBe(want);
  });
});

describe('destinations', () => {
  const cases: { name: string; from: string | null; want: string[] }[] = [
    {
      name: 'every other folder, by its path',
      from: 'checkout',
      want: ['Payments', 'Payments › checkout › retries', 'Payments › refunds', 'Shop'],
    },
    {
      name: 'from home, every folder',
      from: null,
      want: ['Payments', 'Payments › checkout', 'Payments › checkout › retries', 'Payments › refunds', 'Shop'],
    },
  ];
  it.each(cases)('$name', ({ from, want }) => {
    expect(destinations(folders, from).map((d) => d.label)).toEqual(want);
  });
});

describe('folderDestinations', () => {
  const cases: { name: string; id: string; want: (string | null)[] }[] = [
    { name: 'a folder can go home, or into any folder outside it but its own', id: 'checkout', want: [null, 'refunds', 'shop'] },
    { name: 'the innermost can also go up past its folder', id: 'retries', want: [null, 'pay', 'refunds', 'shop'] },
    { name: 'a project can go into another, not into itself', id: 'pay', want: ['shop'] },
    { name: 'a folder that is gone goes nowhere', id: 'nope', want: [] },
  ];
  it.each(cases)('$name', ({ id, want }) => {
    expect(folderDestinations(folders, id).map((d) => d.id)).toEqual(want);
  });
});

describe('freeName', () => {
  const cases: { name: string; taken: string[]; want: string }[] = [
    { name: 'a free name is kept', taken: ['Other'], want: 'Shop' },
    { name: 'a taken one is numbered', taken: ['Shop'], want: 'Shop 2' },
    { name: 'past every taken number', taken: ['Shop', 'Shop 2', 'Shop 3'], want: 'Shop 4' },
  ];
  it.each(cases)('$name', ({ taken, want }) => {
    expect(freeName('Shop', new Set(taken))).toBe(want);
  });
});

describe('copyName', () => {
  const long = 'é'.repeat(512);
  const cases: { name: string; of: string; taken: string[]; want: string }[] = [
    { name: 'says it is a copy', of: 'Shop', taken: [], want: 'Shop (copy)' },
    { name: 'numbers a second one', of: 'Shop', taken: ['Shop (copy)'], want: 'Shop (copy) 2' },
    { name: 'cuts a name too long to add to', of: long, taken: [], want: `${'é'.repeat(500)} (copy)` },
    { name: 'between characters, not inside one', of: '😀'.repeat(512), taken: [], want: `${'😀'.repeat(500)} (copy)` },
  ];
  it.each(cases)('$name', ({ of, taken, want }) => {
    expect(copyName(of, new Set(taken))).toBe(want);
  });
});

describe('planFolderCopy', () => {
  const counting = () => {
    let n = 0;
    return (prefix: string) => `${prefix}-${++n}`;
  };

  it('copies every folder and board, parents first, the top one named beside the original', () => {
    expect(planFolderCopy(folders, boards, 'checkout', counting())).toEqual({
      folders: [
        { id: 'checkout-1', parentId: 'pay', name: 'checkout (copy)' },
        { id: 'retries-3', parentId: 'checkout-1', name: 'retries' },
      ],
      boards: [
        { from: 'b2', id: 'Checkout flow-2', name: 'Checkout flow', folderId: 'checkout-1' },
        { from: 'b3', id: 'Backoff-4', name: 'Backoff', folderId: 'retries-3' },
      ],
    });
  });

  it('numbers the copy when a copy is already there', () => {
    const more = [...folders, { id: 'x', parentId: null, name: 'Shop (copy)' }];
    expect(planFolderCopy(more, boards, 'shop', counting())?.folders[0].name).toBe('Shop (copy) 2');
  });

  it('is nothing for a folder that is gone', () => {
    expect(planFolderCopy(folders, boards, 'nope')).toBeNull();
  });
});
