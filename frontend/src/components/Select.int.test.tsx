import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Select from './Select';

afterEach(cleanup);

const OPTIONS = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana', disabled: true },
  { value: 'c', label: 'Cherry' },
];

function mount(start = 'a') {
  const changed = vi.fn();
  const [value, setValue] = createSignal(start);
  render(() => (
    <label>
      <span>Fruit</span>
      <Select label="Fruit" placeholder="Pick one" value={value()} options={OPTIONS} onChange={(v) => { changed(v); setValue(v); }} />
    </label>
  ));
  return { changed, trigger: screen.getByRole<HTMLButtonElement>('combobox', { name: 'Fruit' }) };
}
const list = () => screen.queryByRole('listbox');
const option = (name: string) => screen.getByRole('option', { name });

describe('Select', () => {
  it.each([
    { name: 'a known value', start: 'c', text: 'Cherry', value: 'c' },
    { name: 'no such value', start: '', text: 'Pick one', value: '' },
  ])('shows $name', ({ start, text, value }) => {
    const { trigger } = mount(start);
    expect([trigger.textContent, trigger.value]).toEqual([text, value]);
  });

  it('picks an option with a press and closes, inside a label', () => {
    const { changed, trigger } = mount();
    fireEvent.click(trigger);
    fireEvent.click(option('Cherry'));
    expect(changed.mock.calls).toEqual([['c']]);
    expect([trigger.textContent, list()]).toEqual(['Cherry', null]);
  });

  it.each([
    { name: 'arrows skip a disabled option', keys: ['ArrowDown', 'ArrowDown', 'Enter'], want: [['c']] },
    { name: 'End then Space', keys: ['ArrowDown', 'End', ' '], want: [['c']] },
    { name: 'a letter jumps to its option', keys: ['ArrowDown', 'c', 'Enter'], want: [['c']] },
    { name: 'the same option changes nothing', keys: ['ArrowDown', 'Enter'], want: [] },
    { name: 'Escape keeps the value', keys: ['ArrowDown', 'ArrowDown', 'Escape'], want: [] },
  ])('by keyboard: $name', ({ keys, want }) => {
    const { changed, trigger } = mount();
    for (const key of keys) fireEvent.keyDown(trigger, { key });
    expect(changed.mock.calls).toEqual(want);
    expect(list()).toBeNull();
  });

  it('keeps Escape from the dialog round it only while open', () => {
    const { trigger } = mount();
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(heard).not.toHaveBeenCalled();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(heard).toHaveBeenCalledOnce();
    window.removeEventListener('keydown', heard);
  });

  it.each([
    { name: 'a press outside', close: () => fireEvent.pointerDown(document.body) },
    { name: 'a resize', close: () => fireEvent(window, new Event('resize')) },
  ])('closes on $name', ({ close }) => {
    const { trigger } = mount();
    fireEvent.click(trigger);
    close();
    expect(list()).toBeNull();
  });
});
