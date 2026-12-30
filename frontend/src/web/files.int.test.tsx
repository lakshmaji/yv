// The browser's file dialogs, with the dialogs themselves faked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickFile, saveFile } from './files';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
});

describe('pickFile', () => {
  const chosen = new File(['x'], 'a.yaml');
  it.each<{ name: string; answer: (input: HTMLInputElement) => void; want: File | null }>([
    {
      name: 'resolves the chosen file',
      answer: (input) => {
        Object.defineProperty(input, 'files', { value: [chosen] });
        input.onchange!(new Event('change'));
      },
      want: chosen,
    },
    { name: 'is null when cancelled', answer: (input) => input.oncancel!(new Event('cancel')), want: null },
  ])('$name, and leaves no input behind', async ({ answer, want }) => {
    let asked = '';
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      asked = this.accept;
      answer(this);
    });
    expect(await pickFile('.yaml,.yml')).toBe(want);
    expect(asked).toBe('.yaml,.yml');
    expect(document.querySelector('input')).toBeNull();
  });
});

const refusal = (name: string) => () => Promise.reject(new DOMException('no', name));
const written: string[] = [];
const dialog = async () => ({
  name: 'chosen.yaml',
  createWritable: async () => ({ write: async (t: string) => void written.push(t), close: async () => {} }),
});

describe('saveFile', () => {
  it.each<{ name: string; picker?: unknown; result: string; downloads: string[]; writes: string[] }>([
    { name: 'writes where the save dialog says', picker: dialog, result: 'chosen.yaml', downloads: [], writes: ['id: b'] },
    { name: 'saves nothing when that is cancelled', picker: refusal('AbortError'), result: '', downloads: [], writes: [] },
    { name: 'downloads when the click is too old for a dialog', picker: refusal('SecurityError'), result: 'b.yaml', downloads: ['b.yaml'], writes: [] },
    { name: 'downloads where there is no save dialog', result: 'b.yaml', downloads: ['b.yaml'], writes: [] },
  ])('$name', async ({ picker, result, downloads, writes }) => {
    written.length = 0;
    if (picker) (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = picker;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    });

    expect(await saveFile('b.yaml', 'id: b')).toBe(result);
    expect(clicked).toEqual(downloads);
    expect(written).toEqual(writes);
  });

  it('passes on any other failure', async () => {
    (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = refusal('NotAllowedError');
    await expect(saveFile('b.yaml', 'x')).rejects.toThrow('no');
  });
});
