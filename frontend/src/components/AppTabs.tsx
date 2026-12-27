import { For } from 'solid-js';
import { appMode, setAppMode, type AppMode } from '../store';
import { withMod } from '../lib/platform';

const TABS: { mode: AppMode; label: string; key: string }[] = [
  { mode: 'commands', label: 'Commands', key: withMod('1') },
  { mode: 'board', label: 'Board', key: withMod('2') },
];

/**
 * The switch between the command runner and the board, centred in the empty
 * band every column header leaves at the top of the window.
 */
export default function AppTabs() {
  return (
    <div class="app-tabs" role="tablist" aria-label="App">
      <For each={TABS}>
        {(t) => (
          <button
            role="tab"
            class="app-tab"
            classList={{ active: appMode() === t.mode }}
            aria-selected={appMode() === t.mode}
            title={`${t.label} (${t.key})`}
            onClick={() => setAppMode(t.mode)}
          >
            {t.label}
          </button>
        )}
      </For>
    </div>
  );
}
