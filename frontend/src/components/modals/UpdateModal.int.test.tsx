// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const state = { restarts: 0, finish: (_: string) => {} };
  (window as unknown as { go: unknown }).go = {
    main: {
      App: {
        RestartToUpdate: () => {
          state.restarts++;
          return new Promise<string>((resolve) => { state.finish = resolve; });
        },
      },
    },
  };
  return state;
});

import { setUpdateModalOpen, setUpdateState } from '../../store';
import UpdateModal from './UpdateModal';

afterEach(cleanup);

describe('restarting into an update', () => {
  it('shows it is installing, and takes one press', async () => {
    setUpdateState({ status: 'ready', current: '1.0.0', version: '1.1.0', canSelfUpdate: true });
    setUpdateModalOpen(true);
    render(() => <UpdateModal />);
    fireEvent.click(screen.getByText('Restart now'));
    const button = screen.getByText('Installing…') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(fake.restarts).toBe(1);

    fake.finish('cancelled');
    expect(await screen.findByText('Restart now')).toBeTruthy();
  });
});
