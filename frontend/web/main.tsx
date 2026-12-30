// The web build's entry, and the only place that names the browser's real
// storage, pickers and compiled Go rules.
import { ErrorBoundary } from 'solid-js';
import { render } from 'solid-js/web';
import '../src/styles.css';
import { guardComposing } from '../src/lib/composingKeys';
import { pickFile, saveFile } from '../src/web/files';
import { createWebHost } from '../src/web/host';
import { storedPanels } from '../src/web/panels';
import { createRules } from '../src/web/rules';
import { indexedDbStore } from '../src/web/storage';
import WebApp from '../src/web/WebApp';
import emptyBoardUrl from './generated/empty-board.pgdata?url';

// Before the app renders, so it is ahead of every other key listener.
guardComposing();

const host = createWebHost({
  store: indexedDbStore('yv-board'),
  rules: createRules(async () => (await import('./loadRules')).loadRules()),
  pickFile,
  saveFile,
  confirm: (message) => window.confirm(message),
  persist: () => navigator.storage?.persist?.(),
  async emptyDatabase() {
    const res = await fetch(emptyBoardUrl);
    if (!res.ok) return '';
    const { blobToBase64 } = await import('../src/board/db/client');
    return blobToBase64(await res.blob());
  },
});

document.getElementById('boot')?.remove();
render(
  () => (
    <ErrorBoundary fallback={(e) => <div role="alert">yv board hit an error: {String(e)}. Reload the page.</div>}>
      <WebApp host={host} panels={storedPanels(localStorage)} />
    </ErrorBoundary>
  ),
  document.getElementById('root')!,
);
