// The browser's file dialogs. Both must be reached straight from a click:
// browsers open a picker only then.

/** The chosen file, or null when the dialog was cancelled. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.hidden = true;
    const done = (file: File | null) => {
      input.remove();
      resolve(file);
    };
    input.onchange = () => done(input.files?.[0] ?? null);
    input.oncancel = () => done(null);
    document.body.append(input); // Safari ignores a detached one
    input.click();
  });
}

interface SaveHandle {
  name: string;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
}
type SavePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<SaveHandle>;

/**
 * Saves text to the user's disk: through a save dialog where the browser has
 * one (Chromium), as a download elsewhere. Resolves the file's name, or "" when
 * the dialog was cancelled.
 */
export async function saveFile(name: string, text: string): Promise<string> {
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker.call(window, {
        suggestedName: name,
        types: [{ description: 'yv board', accept: { 'application/yaml': ['.yaml', '.yml'] } }],
      });
      const out = await handle.createWritable();
      await out.write(text);
      await out.close();
      return handle.name;
    } catch (e) {
      const kind = (e as DOMException).name;
      if (kind === 'AbortError') return '';
      // The click is too old for a dialog (the rules were still downloading):
      // fall through to a download.
      if (kind !== 'SecurityError') throw e;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/yaml' }));
  link.download = name;
  link.click();
  // Not at once: Safari reads the URL after the click returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return name;
}
