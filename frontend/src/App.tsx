import { onMount, onCleanup, createEffect, createSignal, lazy, Match, Show, Suspense, Switch } from 'solid-js';
import {
  projects, setProjects,
  selectedId,
  sidebarWidth, groupsWidth, sidebarCollapsed, groupsCollapsed,
  updateCmdState, loadProjectEnvs,
  spotlightOpen,
  maximizedCmd, setMaximizedCmd, filteredCommands, rowKey,
  setShortcutsModalOpen,
  setAboutModalOpen,
  setUpdateModalOpen, setUpdateState,
  activeView,
  appMode,
  appSettings,
  loadAppSettings,
  setScanModalOpen, setScanHits,
  splashDone,
  incomingConnect,
  incomingShare,
} from './store';
import { go, runtime } from './wails';
import { appKeydown, dialogHeld, openDashboard, openScan, openSettings } from './lib/appKeys';
import { keepAProjectSelected } from './lib/keepSelection';
import { loadStoredProjects } from './lib/loadProjects';
import Sidebar from './components/Sidebar';
import GroupsPanel from './components/GroupsPanel';
import MainPanel from './components/MainPanel';
import StatusBar from './components/StatusBar';
import Spotlight from './components/Spotlight';
import Splash from './components/Splash';
import EnvironmentsModal from './components/modals/EnvironmentsModal';
import EditCommandModal from './components/modals/EditCommandModal';
import DescriptionPreviewModal from './components/modals/DescriptionPreviewModal';
import ShortcutModal from './components/modals/ShortcutModal';
import ProjectSettingsModal from './components/modals/ProjectSettingsModal';
import KeyboardShortcutsModal from './components/modals/KeyboardShortcutsModal';
import AboutModal from './components/modals/AboutModal';
import UpdateModal from './components/modals/UpdateModal';
import SettingsModal from './components/modals/SettingsModal';
import ScanModal from './components/modals/ScanModal';
import IncomingShareModal from './components/modals/IncomingShareModal';
import IncomingConnectModal from './components/modals/IncomingConnectModal';
import DashboardPanel from './components/DashboardPanel';
import DiscoveryPanel from './components/DiscoveryPanel';
import Notice from './components/Notice';
import AppTabs from './components/AppTabs';
import WindowControls from './components/WindowControls';
import { platform } from './lib/platform';

// Lazy so the command runner never downloads PGlite's WASM unless the Board
// tab is opened.
const BoardView = lazy(() => import('./board/components/BoardView'));
import {
  setResourceStats,
} from './store';
import type {
  ResourceStats,
  ProcessStats,
  PeerInfo,
  ScanHit,
  ShareProgress,
  UpdateState,
} from './types';
import {
  setPeers,
  setSharePeer,
  shareBusy,
  setSendProgress,
  setRecvProgress,
  setIncomingResult,
} from './store';
import { offerArrived, offerExpired, offerFailed } from './lib/incomingOffers';
import { connectAsked, connectClosed, connectLost } from './lib/incomingConnects';
import { runKey } from './lib/runKey';
import { flushBeforeQuit } from './lib/quitFlush';
import { guardBackdrops } from './lib/backdrops';

/**
 * Pushes the current column widths onto the body grid.
 *
 * Reads the signals directly rather than taking them as arguments, so a single
 * createEffect keeps the layout in sync and no caller has to remember to pass
 * the view. Outside the command view the groups column collapses to zero — the
 * dashboard and Discovery are app-wide, so per-project groups are meaningless
 * there.
 */
function applyColumnWidths() {
  if (appMode() === 'board') {
    // The board brings its own columns; the runner's collapse to nothing.
    document.body.style.gridTemplateColumns = '0px 0px 1fr';
    return;
  }
  const effectiveSw = sidebarCollapsed() ? 48 : sidebarWidth();
  if (activeView() !== 'commands') {
    document.body.style.gridTemplateColumns = `${effectiveSw}px 0px 1fr`;
    return;
  }
  const effectiveGw = groupsCollapsed() ? 48 : groupsWidth();
  document.body.style.gridTemplateColumns = `${effectiveSw}px ${effectiveGw}px 1fr`;
}

export default function App() {
  onMount(async () => {
    await loadStoredProjects();

    // Re-sync running state from Go backend
    try {
      const runningIds = await go.GetRunningCommands();
      const runningSet = new Set(runningIds || []);
      for (const proj of projects) {
        for (const cmd of proj.commands) {
          const key = runKey(proj.id, cmd.id);
          if (runningSet.has(key)) {
            updateCmdState(key, { running: true });
          }
        }
      }
    } catch { /* ignore */ }
  });

  keepAProjectSelected();

  // Switching project or group unmounts the maximized row — drop the focus
  // rather than leaving an invisible one latched.
  createEffect(() => {
    const id = maximizedCmd();
    if (id && !filteredCommands().some(c => rowKey(c.id) === id)) setMaximizedCmd(null);
  });

  // Keep the environment panel in sync with the selected project.
  createEffect(() => {
    loadProjectEnvs(selectedId(), go.GetEnvironments);
  });

  // The dashboard and its empty state both need to know the metrics toggle
  // before the view is first opened.
  onMount(() => {
    void loadAppSettings(go.GetSettings);
  });

  let unsubFullscreen: (() => void) | undefined;
  let unsubResources: (() => void) | undefined;
  let unsubShortcuts: (() => void) | undefined;
  let unsubAbout: (() => void) | undefined;
  let unsubUpdateMenu: (() => void) | undefined;
  let unsubUpdateState: (() => void) | undefined;
  let unsubSettings: (() => void) | undefined;
  let unsubDashboard: (() => void) | undefined;
  let unsubScan: (() => void) | undefined;
  let unsubScanNew: (() => void) | undefined;
  let unsubFlush: (() => void) | undefined;
  let unsubPeers: Array<() => void> = [];

  onMount(() => {
    onCleanup(guardBackdrops());
    document.addEventListener('keydown', appKeydown);
    unsubFullscreen = runtime.EventsOn('fullscreen-changed', (isFs: boolean) => {
      document.body.classList.toggle('fullscreen', isFs);
    });
    unsubResources = runtime.EventsOn('resource-stats', (stats: ResourceStats) => {
      const map = new Map<string, ProcessStats>();
      for (const p of (stats.commands || [])) {
        map.set(p.key, p);
      }
      setResourceStats(map);
    });
    unsubShortcuts = runtime.EventsOn('open-keyboard-shortcuts', () => {
      setShortcutsModalOpen(true);
    });
    unsubAbout = runtime.EventsOn('open-about', () => {
      setAboutModalOpen(true);
    });
    unsubUpdateMenu = runtime.EventsOn('open-update', () => {
      setUpdateModalOpen(true);
      go.CheckForUpdates();
    });
    // Registered here, not in UpdateModal, for the same reason the share
    // listeners are: the check that matters most runs a few seconds after
    // launch with no dialog mounted. Scoped to the component, it would be
    // missed entirely and the user would only learn about an update by going
    // to look for one.
    unsubUpdateState = runtime.EventsOn('update:state', (s: UpdateState) => {
      setUpdateState(s);
      // Opened only for something actionable. A background check that finds
      // nothing, fails, or reports a dev build stays silent — an app that
      // interrupts you to say it has nothing to say gets its updates turned
      // off.
      if (s.status === 'available' || s.status === 'manual') {
        setUpdateModalOpen(true);
      }
    });
    // ⌘, and ⌘D are native menu accelerators — macOS swallows them before they
    // reach the webview, so they arrive only as these events.
    // Not over a dialog: drawn over an editor, Escape would then ask about
    // discarding in the one underneath, out of sight.
    unsubSettings = runtime.EventsOn('open-settings', openSettings);
    unsubDashboard = runtime.EventsOn('open-dashboard', openDashboard);
    unsubScan = runtime.EventsOn('open-scan', openScan);
    // Go is holding the quit until what only this webview holds is saved.
    unsubFlush = runtime.EventsOn('app:flush', () => void flushBeforeQuit().then(() => go.FlushDone()));

    // The background scan found configs the user has not been asked about.
    // This is the one dialog that can appear unprompted, so it holds back when
    // anything else is up — including the splash — and leaves the Sidebar badge
    // to carry it instead. Nothing is imported either way.
    unsubScanNew = runtime.EventsOn('scan:new', (hits: ScanHit[]) => {
      if (!hits?.length) return;
      setScanHits(hits);
      if (!dialogHeld() && splashDone()) setScanModalOpen(true);
    });

    // Peer and share events are wired here rather than in DiscoveryPanel on
    // purpose: the share node keeps running once started, so an offer can arrive
    // while the user is looking at their commands. A listener scoped to the
    // Discovery view would drop that prompt on the floor and leave the sender
    // waiting on a dialog nobody ever saw.
    unsubPeers = [
      runtime.EventsOn('peer:found', (p: PeerInfo) => {
        // mDNS re-announces periodically, so dedup or a peer grows a new
        // dinosaur every announcement.
        setPeers(prev => (prev.some(x => x.id === p.id) ? prev : [...prev, p]));
      }),
      runtime.EventsOn('peer:lost', (e: { id: string }) => {
        setPeers(prev => prev.filter(x => x.id !== e.id));
        // A peer that vanished mid-connect cannot be let in.
        connectLost(e.id);
        // ...but a transfer in flight is not interrupted just because discovery
        // stopped hearing about the device. Go now holds a peer alive while it
        // is streaming, so this is a backstop: the transfer owns its own errors,
        // and yanking the dialog would hide whichever one it reports.
        if (shareBusy()) return;
        setSharePeer(cur => (cur?.id === e.id ? null : cur));
      }),
      runtime.EventsOn('share:connect-request', connectAsked),
      // Emitted however the request ended — accepted, refused, or timed out —
      // so a prompt is never left on screen for a stream that has gone.
      runtime.EventsOn('share:connect-closed', (e: { requestId: string }) => {
        connectClosed(e.requestId);
      }),
      runtime.EventsOn('share:incoming', offerArrived),
      runtime.EventsOn('share:offer-closed', (e: { transferId: string }) => offerExpired(e.transferId)),
      // Throttled on the Go side, so this fires a few times a second rather
      // than once per chunk.
      runtime.EventsOn('share:progress', (p: ShareProgress) => {
        if (p.direction === 'send') setSendProgress(p);
        else setRecvProgress(p);
      }),
      runtime.EventsOn('share:imported', (e: { summary: string }) => {
        setRecvProgress(null);
        setIncomingResult(e.summary);
        // The projects file was written underneath us; reload so the sidebar
        // shows what arrived without needing a restart.
        void go.LoadProjects()
          .then(loaded => setProjects(loaded as any))
          .catch(() => { /* it is on disk either way */ });
      }),
      // Only a receiver emits this; a failed send is what SendToPeer returns.
      runtime.EventsOn('share:error', offerFailed),
    ];
  });
  onCleanup(() => {
    document.removeEventListener('keydown', appKeydown);
    unsubFullscreen?.();
    unsubResources?.();
    unsubShortcuts?.();
    unsubAbout?.();
    unsubUpdateMenu?.();
    unsubUpdateState?.();
    unsubSettings?.();
    unsubDashboard?.();
    unsubFlush?.();
    unsubScan?.();
    unsubScanNew?.();
    unsubPeers.forEach(off => off());
  });

  // Column widths are driven by one effect, so a resize, a collapse, or a view
  // switch all converge on the same code path.
  createEffect(applyColumnWidths);
  // Its grid row goes with the status bar.
  createEffect(() => document.body.classList.toggle('no-status-bar', !!appSettings().statusBarHidden));

  // The board is mounted the first time its tab opens and then stays mounted
  // (hidden by the body class), so switching tabs keeps the open board, the
  // camera and a paused replay exactly where they were.
  const [boardOpened, setBoardOpened] = createSignal(false);
  createEffect(() => {
    const board = appMode() === 'board';
    if (board) setBoardOpened(true);
    document.body.classList.toggle('board-mode', board);
  });

  return (
    <>
      <AppTabs />
      <Show when={platform === 'linux'}>
        <WindowControls />
      </Show>
      <Sidebar onResize={applyColumnWidths} />
      <Show when={activeView() === 'commands'}>
        <GroupsPanel onResize={applyColumnWidths} />
      </Show>
      <Switch fallback={<MainPanel />}>
        <Match when={activeView() === 'dashboard'}>
          <DashboardPanel />
        </Match>
        <Match when={activeView() === 'discovery'}>
          <DiscoveryPanel />
        </Match>
      </Switch>
      <Show when={boardOpened()}>
        <Suspense fallback={<div class="board-view board-loading">Opening boards…</div>}>
          <BoardView active={() => appMode() === 'board'} />
        </Suspense>
      </Show>
      <Show when={!appSettings().statusBarHidden}>
        <StatusBar />
      </Show>
      <EditCommandModal />
      <DescriptionPreviewModal />
      <ShortcutModal />
      <ProjectSettingsModal />
      <EnvironmentsModal />
      <SettingsModal />
      <ScanModal />
      {/* After the editors, so they are drawn over one (see appKeys). */}
      <KeyboardShortcutsModal />
      <AboutModal />
      <UpdateModal />
      {/* Global, not inside DiscoveryPanel: a request can arrive on any view. */}
      {/* Keyed, so each request starts with an empty form. */}
      <Show when={incomingConnect()?.requestId} keyed>
        <IncomingConnectModal />
      </Show>
      <Show when={incomingShare()?.transferId} keyed>
        <IncomingShareModal />
      </Show>
      <Show when={spotlightOpen()}>
        <Spotlight />
      </Show>
      <Notice />
      {/* Last, so it covers everything. It is fixed-position, so it takes no
          column in the body grid — boot carries on underneath it. */}
      <Show when={!splashDone()}>
        <Splash />
      </Show>
    </>
  );
}
