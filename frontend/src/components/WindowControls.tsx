// The window's buttons and the app menu, on Linux, where the system title bar
// and menu bar are turned off (see customTitleBar in menu.go).
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { openDashboard, openScan, openSettings } from '../lib/appKeys';
import { setAboutModalOpen, setShortcutsModalOpen, setUpdateModalOpen } from '../store';
import { go, runtime } from '../wails';

const REPO = 'https://github.com/lakshmaji/yv';
const HEADERS = '#sidebar-header, #groups-header, #project-header, #dashboard-header, .board-header';

const HELP: { label: string; run: () => void }[] = [
  { label: 'Dashboard', run: openDashboard },
  { label: 'Scan for yv.yaml…', run: openScan },
  { label: 'Keyboard Shortcuts', run: () => setShortcutsModalOpen(true) },
  { label: 'Check for Updates…', run: () => { setUpdateModalOpen(true); void go.CheckForUpdates(); } },
  { label: 'About yv', run: () => setAboutModalOpen(true) },
  { label: 'yv on GitHub', run: () => runtime.BrowserOpenURL(REPO) },
  { label: 'Report an Issue…', run: () => runtime.BrowserOpenURL(`${REPO}/issues`) },
];

export default function WindowControls() {
  const [menu, setMenu] = createSignal(false);
  let root: HTMLDivElement | undefined;

  const onPointer = (e: PointerEvent) => {
    if (!root?.contains(e.target as Node)) setMenu(false);
  };
  // Capture, on the window: the menu takes Escape before the app acts on it.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !menu()) return;
    e.preventDefault();
    e.stopPropagation();
    setMenu(false);
  };
  // A title bar maximizes on a double-click. Only the bare header counts.
  const onDblClick = (e: MouseEvent) => {
    if ((e.target as Element).matches(HEADERS)) runtime.WindowToggleMaximise();
  };
  onMount(() => {
    document.body.classList.add('frameless');
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('dblclick', onDblClick);
    window.addEventListener('keydown', onKey, true);
  });
  onCleanup(() => {
    document.body.classList.remove('frameless');
    document.removeEventListener('pointerdown', onPointer);
    document.removeEventListener('dblclick', onDblClick);
    window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div ref={root} class="window-controls">
      <button title="Settings" aria-label="Settings" onClick={openSettings}>⚙</button>
      <button title="Help" aria-label="Help" aria-haspopup="menu" aria-expanded={menu()} onClick={() => setMenu(!menu())}>?</button>
      <button title="Minimize" aria-label="Minimize" onClick={() => runtime.WindowMinimise()}>—</button>
      <button title="Maximize" aria-label="Maximize" onClick={() => runtime.WindowToggleMaximise()}>▢</button>
      <button class="window-close" title="Close" aria-label="Close" onClick={() => runtime.Quit()}>✕</button>
      <Show when={menu()}>
        <div class="window-menu" role="menu">
          <For each={HELP}>
            {(item) => (
              <button role="menuitem" onClick={() => { setMenu(false); item.run(); }}>{item.label}</button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
