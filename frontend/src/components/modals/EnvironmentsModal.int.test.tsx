// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// wails.ts reads window.go when it is imported, so it has to exist first.
const saved = vi.hoisted(() => {
  const saves: unknown[] = [];
  (window as unknown as { go: unknown }).go = {
    main: {
      App: {
        SaveEnvironments: async (_: string, envs: unknown) => { saves.push(envs); return 'ok'; },
        // Read back once a save lands.
        GetEnvironments: async () => ({ environments: [], activeId: '' }),
      },
    },
  };
  return saves;
});

import { setEnvModalOpen, setProjectEnvs, setSelectedId } from '../../store';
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

// A one-line box drops the line breaks of what is pasted into it, which breaks
// a private key.
describe('a value of several lines', () => {
  beforeEach(() => {
    saved.length = 0;
    setSelectedId('p');
    setProjectEnvs({ environments: [{ id: 'e', name: 'prod', vars: [{ key: 'KEY', value: '', secret: true }] }], activeId: 'e' });
    setEnvModalOpen(true);
    render(() => <EnvironmentsModal />);
  });
  const value = () => document.querySelector<HTMLInputElement | HTMLTextAreaElement>('.env-var-value')!;
  const paste = (text: string) => fireEvent.paste(value(), { clipboardData: { getData: () => text } });

  it('keeps its lines when pasted, masked until revealed, and saves them', async () => {
    expect(paste('-----BEGIN KEY-----\r\nabc\r\n-----END KEY-----\r\n')).toBe(false);
    await Promise.resolve();
    expect([value().tagName, value().value]).toEqual(['TEXTAREA', '-----BEGIN KEY-----\nabc\n-----END KEY-----\n']);
    expect(document.activeElement).toBe(value());
    expect(value().classList.contains('masked')).toBe(true);
    fireEvent.click(screen.getByTitle('Reveal value'));
    expect(value().classList.contains('masked')).toBe(false);
    fireEvent.click(screen.getByText('Save'));
    await Promise.resolve();
    expect(saved).toEqual([{
      environments: [{ id: 'e', name: 'prod', vars: [{ key: 'KEY', value: '-----BEGIN KEY-----\nabc\n-----END KEY-----\n', secret: true }] }],
      activeId: 'e',
    }]);
  });

  it('leaves a single line, newline and all, to the box', () => {
    expect(paste('token\n')).toBe(true);
    expect(value().tagName).toBe('INPUT');
  });

  it('stays a tall box while being typed in, even down to one line', async () => {
    paste('a\nb');
    await Promise.resolve();
    fireEvent.input(value(), { target: { value: 'a' } });
    expect(value().tagName).toBe('TEXTAREA');
    value().blur();
    expect([value().tagName, value().value]).toEqual(['INPUT', 'a']);
  });
});
