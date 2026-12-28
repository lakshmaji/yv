import { describe, expect, it } from 'vitest';
import { copyLabel } from './commandCopy';

describe('copyLabel', () => {
  const taken = new Set(['Serve', 'Serve (copy)', 'Site']);
  const long = 'é'.repeat(200);
  const cases: { name: string; label: string; original: string; want: string }[] = [
    { name: 'the label as it was is called a copy', label: 'Site', original: 'Site', want: 'Site (copy)' },
    { name: 'a second copy is numbered', label: 'Serve', original: 'Serve', want: 'Serve (copy) 2' },
    { name: 'a new label is kept', label: 'Serve debug', original: 'Serve', want: 'Serve debug' },
    { name: 'a new label in use is numbered', label: 'Site', original: 'Serve', want: 'Site 2' },
    { name: 'a command with no label stays without', label: '', original: '', want: '' },
    { name: 'a long one is cut to what a yv.yaml holds', label: long, original: long, want: `${'é'.repeat(188)} (copy)` },
  ];
  it.each(cases)('$name', ({ label, original, want }) => {
    expect(copyLabel(label, original, taken)).toBe(want);
  });
});
