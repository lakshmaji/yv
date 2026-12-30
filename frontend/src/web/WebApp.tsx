// The web build's shell: the board alone, with what the desktop app's shell
// otherwise does for it (keys, dialogs, saving on the way out).
import { lazy, onCleanup, onMount, Suspense } from 'solid-js';
import type { PanelControl } from '../board/components/panels';
import type { BoardHost } from '../board/ports';
import { guardBackdrops } from '../lib/backdrops';
import { flushBeforeQuit, hasUnsaved, runSavers } from '../lib/quitFlush';
import { setAppMode } from '../store';
import { webKeydown } from './keys';
import './web.css';

// Lazy so the shell paints before the board and PGlite have arrived.
const BoardMount = lazy(() => import('../board/components/BoardMount'));

export default function WebApp(p: { host: BoardHost; panels: PanelControl }) {
  // Dialogs answer keys only on the tab in front, and here there is one tab.
  setAppMode('board');

  onMount(() => {
    const releaseBackdrops = guardBackdrops();
    // A page cannot hold its own close as the desktop holds a quit, so it
    // saves as soon as it is hidden, and again on the way out.
    const hidden = () => {
      if (document.visibilityState === 'hidden') void runSavers();
    };
    const leaving = () => void flushBeforeQuit();
    // A save takes longer than a reload waits, so with one outstanding the
    // browser is asked to check first, and it is saved while the user decides.
    const closing = (e: BeforeUnloadEvent) => {
      if (!hasUnsaved()) return;
      e.preventDefault();
      e.returnValue = true; // what WebKit and older Chromium look at
      void runSavers();
    };
    window.addEventListener('beforeunload', closing);
    document.addEventListener('keydown', webKeydown);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', leaving);
    onCleanup(() => {
      releaseBackdrops();
      document.removeEventListener('keydown', webKeydown);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', leaving);
      window.removeEventListener('beforeunload', closing);
    });
  });

  return (
    <>
      <Suspense fallback={<div class="board-view board-loading">Opening boards…</div>}>
        <BoardMount host={p.host} panels={p.panels} active={() => true} />
      </Suspense>
      <footer class="web-note">Boards are saved in this browser only. Export a board to keep a copy.</footer>
    </>
  );
}
