// Which desktop the app is on, read from the webview, and how it writes its
// keys. The key handlers take ⌘ or Ctrl everywhere; only the labels differ.

export type Platform = 'mac' | 'windows' | 'linux';

export function platformOf(navigatorPlatform: string): Platform {
  if (navigatorPlatform.startsWith('Mac')) return 'mac';
  if (navigatorPlatform.startsWith('Win')) return 'windows';
  return 'linux';
}

export const platform = platformOf(typeof navigator === 'undefined' ? '' : navigator.platform);

/** A modifier shortcut as the platform writes it: ⌘K on macOS, Ctrl+K elsewhere. */
export function withMod(key: string, p: Platform = platform): string {
  return p === 'mac' ? `⌘${key}` : `Ctrl+${key}`;
}

/** Shift+key, as it appears after a modifier. */
export function shifted(key: string, p: Platform = platform): string {
  return p === 'mac' ? `⇧${key}` : `Shift+${key}`;
}

// Dashboard is a native menu item, and Ctrl+D is the terminal's end of input:
// see menu.go.
export function dashboardKeys(p: Platform = platform): string {
  return p === 'mac' ? '⌘D' : 'Ctrl+Shift+D';
}

// Settings and the shortcuts list are native menu items, which Windows binds
// differently: see menu_keys_windows.go.
export function settingsKeys(p: Platform = platform): string {
  return p === 'windows' ? 'Ctrl+Shift+S' : withMod(',', p);
}
