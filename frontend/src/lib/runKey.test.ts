import { describe, expect, it } from 'vitest';
import { runKey } from './runKey';

describe('a run key', () => {
  // The literals are what Go builds (runner.Key), separator and all.
  it.each([
    { name: 'joins the project and the command', project: 'shop', cmd: 'up', want: 'shop\u001fup' },
    { name: 'is the command alone without a project', project: '', cmd: 'up', want: 'up' },
  ])('$name', ({ project, cmd, want }) => {
    expect(runKey(project, cmd)).toBe(want);
  });
});
