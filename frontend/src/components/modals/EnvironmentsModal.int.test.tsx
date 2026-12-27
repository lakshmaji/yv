// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

// wails.ts reads window.go when it is imported, so it has to exist first.
vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
});

import { setEnvModalOpen, setProjectEnvs } from '../../store';
import EnvironmentsModal from './EnvironmentsModal';

afterEach(cleanup);

describe('secret values in the environment editor', () => {
  it('stay masked when the revealed row above them is removed', () => {
    setProjectEnvs({
      environments: [{
        id: 'e', name: 'prod',
        vars: [{ key: 'FIRST', value: 'one', secret: true }, { key: 'SECOND', value: 'two', secret: true }],
      }],
      activeId: 'e',
    });
    setEnvModalOpen(true);
    render(() => <EnvironmentsModal />);
    const values = () => [...document.querySelectorAll<HTMLInputElement>('.env-var-value')].map((i) => [i.value, i.type]);

    fireEvent.click(screen.getAllByTitle('Reveal value')[0]);
    expect(values()).toEqual([['one', 'text'], ['two', 'password']]);
    fireEvent.click(screen.getAllByTitle('Remove variable')[0]);
    expect(values()).toEqual([['two', 'password']]);
  });
});
