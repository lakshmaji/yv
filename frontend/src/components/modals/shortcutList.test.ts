import { describe, expect, it } from 'vitest';
import { keyRows, shortcutGroups } from './shortcutList';
import type { Platform } from '../../lib/platform';

describe('the shortcuts list on each platform', () => {
  const cases: { p: Platform; search: string; settings: string; help: string }[] = [
    { p: 'mac', search: '⌘ K', settings: '⌘ ,', help: '⌘ /' },
    { p: 'windows', search: 'Ctrl K', settings: 'Ctrl Shift S', help: 'F1' },
    { p: 'linux', search: 'Ctrl K', settings: 'Ctrl ,', help: 'Ctrl /' },
  ];
  it.each(cases)('$p', ({ p, search, settings, help }) => {
    const items = shortcutGroups(p).flatMap((g) => g.items);
    const combo = (label: string) => items.find((i) => i.label === label)?.combo.join(' ');
    expect([combo('Open Spotlight Search'), combo('Settings'), combo('Keyboard Shortcuts')])
      .toEqual([search, settings, help]);
    if (p !== 'mac') expect(items.flatMap((i) => i.combo).filter((c) => c === '⌘')).toEqual([]);
    // A menu takes its key first, so none may be one the terminal needs.
    expect(items.filter((i) => i.combo.join(' ') === combo('Send EOF'))).toHaveLength(1);
    // Hovering a row lights its keys, so each must be on the drawn keyboard.
    const drawn = new Set(keyRows(p).flat().map((k) => k.code));
    expect(items.flatMap((i) => i.keys).filter((k) => !drawn.has(k))).toEqual([]);
  });
});
