import { describe, it, expect } from 'vitest';
import { applyMarkdownOp, shortcutOp } from './markdownEditor';
import type { Platform } from './platform';

describe('applyMarkdownOp', () => {
  const cases: Array<{
    name: string;
    text: string;
    start: number;
    end: number;
    op: Parameters<typeof applyMarkdownOp>[3];
    want: ReturnType<typeof applyMarkdownOp>;
  }> = [
    {
      name: 'bold wraps a selection',
      text: 'hello world',
      start: 6, end: 11, op: 'bold',
      want: { text: 'hello **world**', start: 6, end: 15 },
    },
    {
      name: 'bold with no selection inserts markers and places the cursor between them',
      text: 'hello ',
      start: 6, end: 6, op: 'bold',
      want: { text: 'hello ****', start: 8, end: 8 },
    },
    {
      name: 'italic wraps a selection',
      text: 'hello world',
      start: 0, end: 5, op: 'italic',
      want: { text: '_hello_ world', start: 0, end: 7 },
    },
    {
      name: 'bold comes off a selection it is round',
      text: 'hello **world**',
      start: 8, end: 13, op: 'bold',
      want: { text: 'hello world', start: 6, end: 11 },
    },
    {
      name: 'bold comes off a selection that holds it',
      text: 'hello **world**',
      start: 6, end: 15, op: 'bold',
      want: { text: 'hello world', start: 6, end: 11 },
    },
    {
      name: 'pressed twice with nothing selected, leaves nothing',
      text: 'hello ****',
      start: 8, end: 8, op: 'bold',
      want: { text: 'hello ', start: 6, end: 6 },
    },
    {
      name: 'bold comes off bold italic and leaves the italic',
      text: '***x***',
      start: 3, end: 4, op: 'bold',
      want: { text: '*x*', start: 1, end: 2 },
    },
    {
      name: 'two bold words selected together are not one to take it off',
      text: '**a** and **b**',
      start: 0, end: 15, op: 'bold',
      want: { text: '****a** and **b****', start: 0, end: 19 },
    },
    {
      name: 'italic leaves the underscores of a name it is inside',
      text: 'DB_HOST_NAME',
      start: 3, end: 7, op: 'italic',
      want: { text: 'DB_*HOST*_NAME', start: 3, end: 9 },
    },
    {
      name: 'and takes its own off again',
      text: 'DB_*HOST*_NAME',
      start: 3, end: 9, op: 'italic',
      want: { text: 'DB_HOST_NAME', start: 3, end: 7 },
    },
    {
      name: 'a selection holding a name’s underscores keeps them',
      text: 'DB_HOST_NAME',
      start: 2, end: 8, op: 'italic',
      want: { text: 'DB*_HOST_*NAME', start: 2, end: 10 },
    },
    {
      name: 'italic comes off a name with underscores of its own',
      text: '_DB_HOST_',
      start: 0, end: 9, op: 'italic',
      want: { text: 'DB_HOST', start: 0, end: 7 },
    },
    {
      name: 'two italic words selected together are not one to take it off',
      text: '_a_ and _b_',
      start: 0, end: 11, op: 'italic',
      want: { text: '__a_ and _b__', start: 0, end: 13 },
    },
    {
      name: 'italic pressed twice inside a word leaves nothing',
      text: 'ab__cd',
      start: 3, end: 3, op: 'italic',
      want: { text: 'abcd', start: 2, end: 2 },
    },
    // `_` makes no italics inside a word, so `*` is used there.
    {
      name: 'italic on the start of a word',
      text: 'foobar',
      start: 0, end: 3, op: 'italic',
      want: { text: '*foo*bar', start: 0, end: 5 },
    },
    {
      name: 'and off it again',
      text: '*foo*bar',
      start: 0, end: 5, op: 'italic',
      want: { text: 'foobar', start: 0, end: 3 },
    },
    {
      name: 'italic on the end of a word',
      text: 'foobar',
      start: 3, end: 6, op: 'italic',
      want: { text: 'foo*bar*', start: 3, end: 8 },
    },
    {
      name: 'italic typed inside a word',
      text: 'abcd',
      start: 2, end: 2, op: 'italic',
      want: { text: 'ab**cd', start: 3, end: 3 },
    },
    {
      name: 'and pressed again there, leaves nothing',
      text: 'ab**cd',
      start: 3, end: 3, op: 'italic',
      want: { text: 'abcd', start: 2, end: 2 },
    },
    {
      name: 'italic comes off bold italic, and leaves the bold',
      text: '***x***',
      start: 3, end: 4, op: 'italic',
      want: { text: '**x**', start: 2, end: 3 },
    },
    {
      name: 'italic goes inside bold, not taking a `*` of it',
      text: '**x**',
      start: 2, end: 3, op: 'italic',
      want: { text: '**_x_**', start: 2, end: 5 },
    },
    // Inside a word a `_` makes no italics, bold markers between or not.
    {
      name: 'italic inside bold that ends a word',
      text: 'foo**bar**',
      start: 5, end: 8, op: 'italic',
      want: { text: 'foo***bar***', start: 5, end: 10 },
    },
    {
      name: 'and pressed again comes off',
      text: 'foo***bar***',
      start: 5, end: 10, op: 'italic',
      want: { text: 'foo**bar**', start: 5, end: 8 },
    },
    {
      name: 'italic inside bold that starts a word',
      text: '**foo**bar',
      start: 2, end: 5, op: 'italic',
      want: { text: '***foo***bar', start: 2, end: 7 },
    },
    {
      name: 'nor from a bold selected whole',
      text: '**x**',
      start: 0, end: 5, op: 'italic',
      want: { text: '_**x**_', start: 0, end: 7 },
    },
    {
      name: 'code wraps a selection',
      text: 'run make',
      start: 4, end: 8, op: 'code',
      want: { text: 'run `make`', start: 4, end: 10 },
    },
    {
      name: 'link with a selection uses it as the label',
      text: 'see docs',
      start: 4, end: 8, op: 'link',
      want: { text: 'see [docs](url)', start: 5, end: 9 },
    },
    {
      name: 'link with no selection inserts a placeholder label',
      text: '',
      start: 0, end: 0, op: 'link',
      want: { text: '[text](url)', start: 1, end: 5 },
    },
    {
      name: 'list inserts a template at the cursor',
      text: 'notes:\n',
      start: 7, end: 7, op: 'list',
      want: { text: 'notes:\n- ', start: 9, end: 9 },
    },
  ];

  for (const tc of cases) {
    it(tc.name, () => {
      expect(applyMarkdownOp(tc.text, tc.start, tc.end, tc.op)).toEqual(tc.want);
    });
  }
});

describe('shortcutOp', () => {
  const none = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  const cases: { name: string; key: string; held: Partial<typeof none>; p: Platform; want: string | null }[] = [
    { name: '⌘B is bold', key: 'b', held: { metaKey: true }, p: 'mac', want: 'bold' },
    { name: '⌘I is italic', key: 'i', held: { metaKey: true }, p: 'mac', want: 'italic' },
    { name: 'Ctrl+B elsewhere is bold', key: 'B', held: { ctrlKey: true }, p: 'linux', want: 'bold' },
    { name: 'Ctrl+B on macOS is the cursor\'s', key: 'b', held: { ctrlKey: true }, p: 'mac', want: null },
    { name: 'a plain b is typed', key: 'b', held: {}, p: 'mac', want: null },
    { name: 'with Shift it is something else', key: 'b', held: { metaKey: true, shiftKey: true }, p: 'mac', want: null },
    { name: 'other keys are left alone', key: 'k', held: { metaKey: true }, p: 'mac', want: null },
  ];
  it.each(cases)('$name', ({ key, held, p, want }) => {
    expect(shortcutOp({ ...none, ...held, key }, p)).toBe(want);
  });
});
