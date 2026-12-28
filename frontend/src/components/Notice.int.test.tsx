// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { dismissNotice, notice, notify } from '../lib/notify';
import Notice from './Notice';

afterEach(() => {
  cleanup();
  while (notice()) dismissNotice();
});

describe('a message', () => {
  it('shows until dismissed, with the next one after it', async () => {
    render(() => <Notice />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    notify('Imported 3 project(s)');
    notify('Save failed: error: disk full');
    expect(screen.getByRole('alertdialog').textContent).toContain('Imported 3 project(s)');
    const ok = screen.getByRole('button', { name: 'OK' });
    await vi.waitFor(() => expect(document.activeElement).toBe(ok));
    fireEvent.click(ok);
    expect(screen.getByRole('alertdialog').textContent).toContain('Save failed: error: disk full');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  // After "Save failed" over an editor, the cursor was left nowhere.
  it('gives the focus back to what had it, once dismissed', async () => {
    render(() => (
      <>
        <div class="modal-overlay"><input aria-label="Name" /></div>
        <Notice />
      </>
    ));
    const field = screen.getByLabelText('Name');
    field.focus();
    notify('Save failed: disk full');
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'OK' }));
    fireEvent.click(document.activeElement!);
    expect(document.activeElement).toBe(field);
  });
});
