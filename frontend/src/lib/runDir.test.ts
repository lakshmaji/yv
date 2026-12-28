import { describe, expect, it } from 'vitest';
import type { Project } from '../types';
import { runDir } from './runDir';

const project: Project = {
  id: 'p', name: 'p', workingDir: '/p', groups: ['api', 'ios'], groupPaths: { api: '/p/api', ios: 'ios' }, commands: [],
};

describe('runDir', () => {
  const cases: { name: string; group: string; own?: string; want: string }[] = [
    { name: 'the command\'s own folder wins', group: 'api', own: '/own', want: '/own' },
    { name: 'then its group\'s', group: 'api', want: '/p/api' },
    { name: 'then the project\'s when the group has none', group: 'web', want: '/p' },
    { name: 'and for an ungrouped command', group: '', want: '/p' },
    { name: 'an empty own folder is none', group: 'api', own: '', want: '/p/api' },
    { name: 'a relative own folder is inside the project\'s, not the group\'s', group: 'api', own: 'web/app', want: '/p/web/app' },
    { name: 'so is a relative group folder', group: 'ios', want: '/p/ios' },
    { name: 'and one that climbs out', group: '', own: '../lib', want: '/p/../lib' },
    { name: 'a home folder is not relative', group: '', own: '~/tools', want: '~/tools' },
    { name: 'nor is a drive letter', group: '', own: 'C:\\tools', want: 'C:\\tools' },
    { name: 'nor a rooted Windows path', group: '', own: '\\tools', want: '\\tools' },
  ];
  it.each(cases)('$name', ({ group, own, want }) => {
    expect(runDir(project, { id: 'c', label: 'c', command: 'x', group, workingDir: own })).toBe(want);
  });

  const bases: { name: string; base: string; want: string }[] = [
    { name: 'a trailing slash is not doubled', base: '/p/', want: '/p/sub' },
    { name: 'the root folder has one slash', base: '/', want: '/sub' },
    { name: 'a home project folder stays one for Go to expand', base: '~/p', want: '~/p/sub' },
    { name: 'with no project folder it is left as typed', base: '', want: 'sub' },
  ];
  it.each(bases)('$name', ({ base, want }) => {
    expect(runDir({ ...project, workingDir: base }, { id: 'c', label: 'c', command: 'x', group: '', workingDir: 'sub' })).toBe(want);
  });
});
