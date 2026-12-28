import { describe, expect, it } from 'vitest';
import { commandName } from './commandName';

describe('a command name', () => {
  it.each([
    { name: 'is its label', cmd: { id: 'up', label: 'Start the stack' }, want: 'Start the stack' },
    { name: 'is its id without one', cmd: { id: 'up', label: '' }, want: 'up' },
    { name: 'is its id when the file left it out', cmd: { id: 'up' }, want: 'up' },
  ])('$name', ({ cmd, want }) => {
    expect(commandName(cmd)).toBe(want);
  });
});
