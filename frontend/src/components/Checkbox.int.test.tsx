import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Checkbox from './Checkbox';

afterEach(cleanup);

describe('Checkbox', () => {
  it.each([
    { name: 'ticks', checked: false, disabled: false, want: [[true]] },
    { name: 'unticks', checked: true, disabled: false, want: [[false]] },
    { name: 'does nothing when disabled', checked: false, disabled: true, want: [] },
  ])('$name by a press on its label', ({ checked, disabled, want }) => {
    const changed = vi.fn();
    render(() => (
      <label>
        <Checkbox class="extra" checked={checked} disabled={disabled} onChange={(e) => changed(e.currentTarget.checked)} />
        Loop
      </label>
    ));
    expect(screen.getByRole('checkbox', { name: 'Loop' }).className).toBe('checkbox extra');
    fireEvent.click(screen.getByText('Loop'));
    expect(changed.mock.calls).toEqual(want);
  });
});
