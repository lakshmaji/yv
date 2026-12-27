import { describe, expect, it } from 'vitest';
import type { Project } from '../types';
import { groupDeletionQuestion } from './groupDeletion';

const command = (id: string, group: string) => ({ id, label: id, command: 'make', group });
const project: Project = {
  id: 'p', name: 'shop', workingDir: '/shop', groups: ['api', 'web', 'infra', 'new'],
  groupPaths: { api: '/shop/api', infra: '/shop/infra' },
  commands: [command('a', 'api'), command('b', 'web'), command('c', 'web')],
};

describe('what deleting a group would lose', () => {
  it.each<{ name: string; group: string; question: string | null }>([
    { name: 'a command and a folder', group: 'api', question: 'Delete “api”? Its command stays, ungrouped. Its folder is forgotten.' },
    { name: 'several commands', group: 'web', question: 'Delete “web”? Its 2 commands stay, ungrouped.' },
    { name: 'only a folder', group: 'infra', question: 'Delete “infra”? Its folder is forgotten.' },
    { name: 'nothing', group: 'new', question: null },
  ])('$name', ({ group, question }) => {
    expect(groupDeletionQuestion(project, group)).toBe(question);
  });
});
