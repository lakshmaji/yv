import { describe, expect, it } from 'vitest';
import { platformOf, settingsKeys, shifted, withMod, type Platform } from './platform';

describe('platformOf', () => {
  const cases: { name: string; reported: string; want: Platform }[] = [
    { name: 'macOS', reported: 'MacIntel', want: 'mac' },
    { name: 'Windows', reported: 'Win32', want: 'windows' },
    { name: 'Linux', reported: 'Linux x86_64', want: 'linux' },
    { name: 'an unnamed webview is treated as Linux', reported: '', want: 'linux' },
  ];
  it.each(cases)('$name', ({ reported, want }) => {
    expect(platformOf(reported)).toBe(want);
  });
});

describe('key labels', () => {
  const cases: { p: Platform; search: string; redo: string; settings: string }[] = [
    { p: 'mac', search: '⌘K', redo: '⌘⇧Z', settings: '⌘,' },
    { p: 'windows', search: 'Ctrl+K', redo: 'Ctrl+Shift+Z', settings: 'Ctrl+Shift+S' },
    { p: 'linux', search: 'Ctrl+K', redo: 'Ctrl+Shift+Z', settings: 'Ctrl+,' },
  ];
  it.each(cases)('$p', ({ p, search, redo, settings }) => {
    expect(withMod('K', p)).toBe(search);
    expect(withMod(shifted('Z', p), p)).toBe(redo);
    expect(settingsKeys(p)).toBe(settings);
  });
});
