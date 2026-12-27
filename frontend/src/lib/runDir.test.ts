import { describe, expect, it } from 'vitest';
import type { Project } from '../types';
import { runDir } from './runDir';

const project: Project = {
  id: 'p', name: 'p', workingDir: '/p', groups: ['api'], groupPaths: { api: '/p/api' }, commands: [],
};

describe('runDir', () => {
  const cases: { name: string; group: string; own?: string; want: string }[] = [
    { name: 'the command\'s own folder wins', group: 'api', own: '/own', want: '/own' },
    { name: 'then its group\'s', group: 'api', want: '/p/api' },
    { name: 'then the project\'s when the group has none', group: 'web', want: '/p' },
    { name: 'and for an ungrouped command', group: '', want: '/p' },
    { name: 'an empty own folder is none', group: 'api', own: '', want: '/p/api' },
  ];
  it.each(cases)('$name', ({ group, own, want }) => {
    expect(runDir(project, { id: 'c', label: 'c', command: 'x', group, workingDir: own })).toBe(want);
  });
});
