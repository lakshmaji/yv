// The keyboard shortcuts dialog's keyboard and list, as each platform has them.

import type { Platform } from '../../lib/platform';

// A single physical key on the rendered keyboard. `code` is the identifier a
// shortcut references to light the key up; keys with no code are decorative.
export type Key = { code?: string; label: string; w?: number };

// A keyboard shortcut: its human label, the pretty combo chips shown on the
// right, and the set of key `code`s it lights up on the keyboard when hovered.
export type Shortcut = { label: string; combo: string[]; keys: string[] };

export function keyRows(p: Platform): Key[][] {
  const mac = p === 'mac';
  const arrows: Key[] = [
    { code: 'left', label: '←' }, { code: 'up', label: '↑' },
    { code: 'down', label: '↓' }, { code: 'right', label: '→' },
  ];
  const bottom: Key[] = mac
    ? [
      { code: 'fn', label: 'fn' },
      { code: 'ctrl', label: 'control', w: 1.4 },
      { code: 'opt', label: 'option', w: 1.3 },
      { code: 'cmd', label: 'command', w: 1.6 },
      { code: 'space', label: '', w: 6 },
      { code: 'cmd', label: 'command', w: 1.6 },
      { code: 'opt', label: 'option', w: 1.3 },
    ]
    : [
      { code: 'ctrl', label: 'ctrl', w: 1.6 },
      { label: 'win', w: 1.3 },
      { label: 'alt', w: 1.3 },
      { code: 'space', label: '', w: 6 },
      { label: 'alt', w: 1.3 },
      { label: 'win', w: 1.3 },
      { code: 'ctrl', label: 'ctrl', w: 1.6 },
    ];
  return [
    [
      { code: 'esc', label: 'esc', w: 1.4 },
      { code: 'f1', label: 'F1' }, { label: 'F2' }, { label: 'F3' }, { label: 'F4' },
      { label: 'F5' }, { label: 'F6' }, { label: 'F7' }, { label: 'F8' },
      { label: 'F9' }, { label: 'F10' }, { label: 'F11' }, { label: 'F12' },
    ],
    [
      { code: '`', label: '`' }, { code: '1', label: '1' }, { code: '2', label: '2' },
      { code: '3', label: '3' }, { code: '4', label: '4' }, { code: '5', label: '5' },
      { code: '6', label: '6' }, { code: '7', label: '7' }, { code: '8', label: '8' },
      { code: '9', label: '9' }, { code: '0', label: '0' }, { code: '-', label: '-' },
      { code: '=', label: '=' }, { code: 'delete', label: mac ? 'delete' : 'backspace', w: 1.6 },
    ],
    [
      { code: 'tab', label: 'tab', w: 1.4 },
      { code: 'q', label: 'Q' }, { code: 'w', label: 'W' }, { code: 'e', label: 'E' },
      { code: 'r', label: 'R' }, { code: 't', label: 'T' }, { code: 'y', label: 'Y' },
      { code: 'u', label: 'U' }, { code: 'i', label: 'I' }, { code: 'o', label: 'O' },
      { code: 'p', label: 'P' }, { code: '[', label: '[' }, { code: ']', label: ']' },
      { code: '\\', label: '\\', w: 1.1 },
    ],
    [
      { code: 'caps', label: 'caps', w: 1.7 },
      { code: 'a', label: 'A' }, { code: 's', label: 'S' }, { code: 'd', label: 'D' },
      { code: 'f', label: 'F' }, { code: 'g', label: 'G' }, { code: 'h', label: 'H' },
      { code: 'j', label: 'J' }, { code: 'k', label: 'K' }, { code: 'l', label: 'L' },
      { code: ';', label: ';' }, { code: '\'', label: '\'' },
      { code: 'return', label: mac ? 'return' : 'enter', w: 1.9 },
    ],
    [
      { code: 'shift', label: 'shift', w: 2.2 },
      { code: 'z', label: 'Z' }, { code: 'x', label: 'X' }, { code: 'c', label: 'C' },
      { code: 'v', label: 'V' }, { code: 'b', label: 'B' }, { code: 'n', label: 'N' },
      { code: 'm', label: 'M' }, { code: ',', label: ',' }, { code: '.', label: '.' },
      { code: '/', label: '/' }, { code: 'shift', label: 'shift', w: 2.2 },
    ],
    [...bottom, ...arrows],
  ];
}

export function shortcutGroups(p: Platform): { title: string; items: Shortcut[] }[] {
  const mac = p === 'mac';
  const mod = mac ? '⌘' : 'Ctrl';
  const modKey = mac ? 'cmd' : 'ctrl';
  const ctrl = mac ? '⌃' : 'Ctrl';
  const withMod = (label: string, chip: string, key: string): Shortcut =>
    ({ label, combo: [mod, chip], keys: [modKey, key] });
  // Windows binds these two menu items differently: see menu_keys_windows.go.
  const settings: Shortcut = p === 'windows'
    ? { label: 'Settings', combo: ['Ctrl', 'Shift', 'S'], keys: ['ctrl', 'shift', 's'] }
    : withMod('Settings', ',', ',');
  const dashboard: Shortcut = mac
    ? withMod('Dashboard', 'D', 'd')
    : { label: 'Dashboard', combo: ['Ctrl', 'Shift', 'D'], keys: ['ctrl', 'shift', 'd'] };
  const shortcuts: Shortcut = p === 'windows'
    ? { label: 'Keyboard Shortcuts', combo: ['F1'], keys: ['f1'] }
    : withMod('Keyboard Shortcuts', '/', '/');
  return [
    {
      title: 'General',
      items: [
        withMod('Commands', '1', '1'),
        withMod('Board', '2', '2'),
        withMod('Open Spotlight Search', 'K', 'k'),
        withMod('Toggle Sidebar', 'B', 'b'),
        withMod('Stop All Commands', '.', '.'),
        dashboard,
        settings,
        shortcuts,
        withMod('Save the Open Editor', 'S', 's'),
        withMod('Save the Open Editor', '↵', 'return'),
        withMod('Bold in a Description', 'B', 'b'),
        withMod('Italic in a Description', 'I', 'i'),
        { label: 'Close / Cancel', combo: ['esc'], keys: ['esc'] },
      ],
    },
    {
      title: 'Interactive Command',
      items: [
        { label: 'Send Input', combo: ['↵'], keys: ['return'] },
        { label: 'Interrupt', combo: [ctrl, 'C'], keys: ['ctrl', 'c'] },
        { label: 'Send EOF', combo: [ctrl, 'D'], keys: ['ctrl', 'd'] },
      ],
    },
    {
      title: 'Board',
      items: [
        withMod('Find a Component', 'F', 'f'),
        { label: 'Play / Pause Replay', combo: ['space'], keys: ['space'] },
        { label: 'Step Back / Forward', combo: ['←', '→'], keys: ['left', 'right'] },
        { label: 'Up One Level', combo: ['esc'], keys: ['esc'] },
        { label: 'Delete Selection (Edit)', combo: ['⌫'], keys: ['delete'] },
        withMod('Undo', 'Z', 'z'),
        { label: 'Redo', combo: [mod, mac ? '⇧' : 'Shift', 'Z'], keys: [modKey, 'shift', 'z'] },
      ],
    },
    {
      title: 'Spotlight',
      items: [
        { label: 'Move Selection', combo: ['↑', '↓'], keys: ['up', 'down'] },
        { label: 'Reveal Command', combo: ['↵'], keys: ['return'] },
        withMod('Reveal & Run', '↵', 'return'),
        { label: 'Close', combo: ['esc'], keys: ['esc'] },
      ],
    },
  ];
}
