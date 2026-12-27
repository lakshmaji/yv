import { createSignal, createMemo } from 'solid-js';
import { createStore } from 'solid-js/store';
import type {
  Project,
  CmdState,
  ShortcutState,
  ProcessStats,
  ProjectEnvs,
  EnvVar,
  AppSettings,
  MetricGroupBy,
  MetricsQuery,
  MetricsResult,
  FrequencyResult,
  ActivityHeatmap,
  PeerInfo,
  IncomingShare,
  IncomingConnect,
  ShareProgress,
  UpdateState,
  ScanHit,
} from './types';
import { variantById } from './lib/drone';
import { notify } from './lib/notify';
import { runKey } from './lib/runKey';

const DEFAULT_CMD_STATE: CmdState = {
  lines: [], collapsed: true, exitCode: null, stopped: false, running: false, trimmedCount: 0,
};

const DEFAULT_SC_STATE: ShortcutState = {
  running: false, finalState: null, steps: {},
};

// Projects — deep reactive store
const [projects, setProjects] = createStore<Project[]>([]);

// Selection
const [selectedId, setSelectedId] = createSignal<string | null>(null);
const [selectedGroup, setSelectedGroup] = createSignal('All');

// Global Spotlight-style command search
const [spotlightOpen, setSpotlightOpen] = createSignal(false);
const [searchQuery, setSearchQuery] = createSignal('');

// Command revealed from Spotlight — flashes briefly so the user can spot the row.
const [highlightedCmd, setHighlightedCmdSignal] = createSignal<string | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

function setHighlightedCmd(cmdId: string | null) {
  clearTimeout(highlightTimer);
  setHighlightedCmdSignal(cmdId);
  if (cmdId) {
    highlightTimer = setTimeout(() => setHighlightedCmdSignal(null), 2000);
  }
}

// Command whose terminal is blown up to fill the window, by run key. Only one at
// a time — a single signal is the enforcement, not a per-row flag.
const [maximizedCmd, setMaximizedCmdSignal] = createSignal<string | null>(null);

/** Maximizes a command (expanding its terminal), or restores when passed null. */
function setMaximizedCmd(key: string | null) {
  if (key) updateCmdState(key, { collapsed: false });
  setMaximizedCmdSignal(key);
}

// Environments of the selected project (loaded from Go, which owns the secrets file)
const [projectEnvs, setProjectEnvs] = createSignal<ProjectEnvs>({ environments: [], activeId: '' });
const [envModalOpen, setEnvModalOpen] = createSignal(false);

// The launch splash. Lives here rather than in App.tsx so it is one flag the
// whole tree can read — the boar covers the window while boot runs underneath,
// and anything that needs to know whether the app is visible yet asks this.
//
// Seeded already-done in dev after the first run of a session: `wails dev`
// hot-reloads on every save, and a 2.5s splash in front of each of them makes
// the app unusable to work on. A production build has no such flag and always
// plays it.
function splashAlreadySeen(): boolean {
  if (!import.meta.env.DEV) return false;
  try {
    if (sessionStorage.getItem('yv-splash-seen')) return true;
    sessionStorage.setItem('yv-splash-seen', '1');
  } catch {
    // Storage disabled — showing the splash again is the harmless outcome.
  }
  return false;
}

const [splashDone, setSplashDone] = createSignal(splashAlreadySeen());

// Keyboard shortcuts help modal (opened from the Help menu / ⌘/)
const [shortcutsModalOpen, setShortcutsModalOpen] = createSignal(false);

// About dialog (opened from Help → About yv)
const [aboutModalOpen, setAboutModalOpen] = createSignal(false);

// Update dialog (opened from Help → Check for Updates…, from About, or by the
// background check finding something).
const [updateModalOpen, setUpdateModalOpen] = createSignal(false);

// The last state Go published.
//
// Held here rather than in the dialog because the check that matters most runs
// four seconds after launch, with no dialog mounted. A signal scoped to the
// component would miss it entirely, and the user would learn about an update
// only if they happened to go looking.
const [updateState, setUpdateState] = createSignal<UpdateState>({
  status: 'idle',
  current: '',
  canSelfUpdate: false,
});

/** True while a check or download is running, so buttons can disable. */
const updateBusy = createMemo(() => {
  const s = updateState().status;
  return s === 'checking' || s === 'downloading';
});

// Which main view is showing. Dashboard and Discovery are app-wide rather than
// per-project, so they replace both the command list and the (meaningless there)
// groups column.
const [activeView, setActiveView] = createSignal<'commands' | 'dashboard' | 'discovery'>('commands');

// Which app the window is showing: the command runner (every view above) or
// the board designer. Separate from activeView so switching to the board and
// back returns to whichever command view was open.
export type AppMode = 'commands' | 'board';
const [appMode, setAppMode] = createSignal<AppMode>('commands');

// Discovery landscape. The seed lives here rather than in the panel so leaving
// the view and coming back shows the same world instead of silently rerolling.
const [discoverySeed, setDiscoverySeed] = createSignal(20260806);
const [discoveryMotion, setDiscoveryMotion] = createSignal(true);

/**
 * The scanning drone's life.
 *
 * 'flying' → it is out looking. 'bursting' → the sweep came up empty and it is
 * going up in smoke. 'gone' → nothing on the map, and the no-devices dialog is
 * what the user sees instead.
 *
 * Here rather than in the panel because the dialog outlives a single sweep: the
 * user picks the next airframe in it, and that choice has to survive the panel
 * re-rendering around it.
 */
type DroneState = 'flying' | 'bursting' | 'gone';
const [droneState, setDroneState] = createSignal<DroneState>('flying');

/**
 * Bumped every time a drone is launched, and mixed into the route seed — so
 * "send another drone" flies a genuinely new circuit rather than repeating the
 * one that just failed.
 */
const [droneLaunch, setDroneLaunch] = createSignal(0);

/** The no-devices dialog. Dismissible: the map is worth looking at regardless. */
const [noDevicesOpen, setNoDevicesOpen] = createSignal(false);

/** Sends a new drone out, with whatever variant is currently chosen. */
function launchDrone(): void {
  setNoDevicesOpen(false);
  setDroneLaunch((n) => n + 1);
  setDroneState('flying');
}

// Nearby yv instances. Each one is a dinosaur on the Discovery map; an empty
// list means an empty island, which is the honest thing to show.
const [peers, setPeers] = createSignal<PeerInfo[]>([]);

// A clicked dinosaur only knows its own name, so this is how the click gets back
// to a peer id. Hostnames can collide; first match wins, which is the same
// animal the user pointed at as far as the name is concerned.
const peerByName = createMemo(() => {
  const byName = new Map<string, PeerInfo>();
  for (const p of peers()) {
    if (!byName.has(p.name)) byName.set(p.name, p);
  }
  return byName;
});

// Outbound share: the peer whose dinosaur was tapped, null when the modal is shut.
const [sharePeer, setSharePeer] = createSignal<PeerInfo | null>(null);
const [shareBusy, setShareBusy] = createSignal(false);
const [shareError, setShareError] = createSignal<string | null>(null);
// Set once a transfer lands, so the modal can say so before closing itself.
const [shareDone, setShareDone] = createSignal<string | null>(null);

/**
 * Which step of the outbound flow is on screen.
 *
 * Connecting is its own dialog because it is a different question, answered by
 * a different person: it asks whether that device will talk to you at all, and
 * it is settled by someone typing a code you read to them. Folding it into
 * "what do you want to send?" meant composing a whole transfer before finding
 * out you were not welcome.
 */
type ShareStage = 'connect' | 'transfer';
const [shareStage, setShareStage] = createSignal<ShareStage>('connect');

// The code that opened the connection. The transfer that follows no longer
// needs it — the far end remembers who it let in — but it is kept so the share
// dialog can say which session it belongs to.
const [sharePin, setSharePin] = createSignal('');

// A nearby device asking to connect to us. Null when nothing is pending.
const [incomingConnect, setIncomingConnect] = createSignal<IncomingConnect | null>(null);

// Bytes moved on the transfer in flight, one per direction. Cleared when the
// dialog that shows them closes, so a stale bar cannot outlive its transfer.
const [sendProgress, setSendProgress] = createSignal<ShareProgress | null>(null);
const [recvProgress, setRecvProgress] = createSignal<ShareProgress | null>(null);

// Inbound share awaiting a decision.
const [incomingShare, setIncomingShare] = createSignal<IncomingShare | null>(null);
const [incomingBusy, setIncomingBusy] = createSignal(false);
const [incomingResult, setIncomingResult] = createSignal<string | null>(null);
// Set when an inbound transfer fails. Its own signal rather than reusing
// incomingResult, which is rendered as a success and would put a tick next to a
// failure.
const [incomingError, setIncomingError] = createSignal<string | null>(null);

/**
 * Opens the outbound flow for a peer, at whichever step that peer requires.
 *
 * One function rather than each call site deciding for itself, so the rule
 * "nothing is offered to a device we have not connected to" holds wherever a
 * share is started from.
 */
function openShareWith(peer: PeerInfo): void {
  setShareError(null);
  setShareDone(null);
  setShareBusy(false);
  setSharePin('');
  setSendProgress(null);
  // Always the connect step. Every device requires a code, so there is no
  // branch here to get wrong.
  setShareStage('connect');
  setSharePeer(peer);
}

/** Called by the connect dialog once the far end has let us in. */
function pinAccepted(pin: string): void {
  setSharePin(pin);
  setShareError(null);
  setShareStage('transfer');
}

/** Clears every transient bit of outbound share state. */
function resetShareState(): void {
  setSharePeer(null);
  setShareBusy(false);
  setShareError(null);
  setShareDone(null);
  setSharePin('');
  setShareStage('connect');
  setSendProgress(null);
}

// Global settings modal (opened from View → Settings… / ⌘,)
const [settingsModalOpen, setSettingsModalOpen] = createSignal(false);

// --- yv.yaml folder scanning ---

const [scanModalOpen, setScanModalOpen] = createSignal(false);

// Hits the user has been shown but not yet answered for. Lives here rather
// than in the modal because the background scan finds them while the dialog is
// unmounted, and the Sidebar badge reads the same list.
const [scanHits, setScanHits] = createSignal<ScanHit[]>([]);
const [appSettings, setAppSettings] = createSignal<AppSettings>({
  schemaVersion: 1,
  metricsEnabled: false,
  retentionDays: 365,
  panels: ['stats', 'memory', 'frequency', 'activity'],
  soundMuted: false,
  audioClips: [],
  waterStill: false,
});

/**
 * Whether the sea and the rivers are moving.
 *
 * Read straight off settings rather than mirrored into its own signal, so the
 * map follows a Save immediately and there is no second copy to fall out of step.
 */
const waterMotion = createMemo(() => !appSettings().waterStill);

/**
 * The airframe the next drone will be. Declared here rather than beside the other
 * drone state because a memo runs on creation, and this one reads appSettings.
 */
const droneVariant = createMemo(() => variantById(appSettings().droneVariant));

/** The user's rotor-hum clip, or null when they haven't picked one. */
const droneFanClip = createMemo(() => appSettings().droneFanClip?.trim() || null);

/** The user's clip for a drone coming down, or null. */
const droneCrashClip = createMemo(() => appSettings().droneCrashClip?.trim() || null);

// Dashboard controls. Memory vs CPU is not a toggle — both charts render, and
// the Settings panel list is what turns either off.
const [dashGroupBy, setDashGroupBy] = createSignal<MetricGroupBy>('command');
const [dashRangeDays, setDashRangeDays] = createSignal(1);

// Dashboard data
const [metricsResult, setMetricsResult] = createSignal<MetricsResult | null>(null);
const [frequencyResult, setFrequencyResult] = createSignal<FrequencyResult | null>(null);
const [activityHeatmap, setActivityHeatmap] = createSignal<ActivityHeatmap | null>(null);
const [dashLoading, setDashLoading] = createSignal(false);
const [dashError, setDashError] = createSignal('');

// Per-command terminal state
const [cmdState, setCmdState] = createSignal<Map<string, CmdState>>(new Map(), { equals: false });

// Per-shortcut execution state
const [shortcutState, setShortcutState] = createSignal<Map<string, ShortcutState>>(new Map(), { equals: false });

// Wails event listener unsubscribers, and how to answer whoever awaits a run
// that a new one replaces before it could report back.
const listeners = new Map<string, {
  offOutput: () => void;
  offDone: () => void;
  offPostDone: (() => void) | null;
  replaced: () => void;
}>();

// Layout
const [sidebarWidth, setSidebarWidth] = createSignal(220);
const [groupsWidth, setGroupsWidth] = createSignal(220);
const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false);
const [groupsCollapsed, setGroupsCollapsed] = createSignal(false);

// Per-command resource stats (updated by resource-stats event)
const [resourceStats, setResourceStats] = createSignal<Map<string, ProcessStats>>(new Map(), { equals: false });

// Modal state
const [editingCmd, setEditingCmd] = createSignal<string | null>(null);
const [previewingCmd, setPreviewingCmd] = createSignal<string | null>(null);
const [editingShortcut, setEditingShortcut] = createSignal<string | null>(null);
const [settingsProjectId, setSettingsProjectId] = createSignal<string | null>(null);

// Derived
const selectedProject = createMemo(() => projects.find(p => p.id === selectedId()) || null);

/** The run key of a command of the selected project, whose rows are on screen. */
const rowKey = (cmdId: string) => runKey(selectedId() ?? '', cmdId);

const visibleGroups = createMemo(() => {
  const proj = selectedProject();
  if (!proj) return [];
  const stored = proj.groups || [];
  const derived = (proj.commands || []).map(c => c.group).filter(Boolean);
  // "All" is the list of every command, not a group of its own.
  return [...new Set([...stored, ...derived])].filter((g) => g !== 'All').sort();
});

// Commands shown in the main panel — filtered by the selected group only.
// Search is global and lives in the Spotlight overlay, not in this list.
const filteredCommands = createMemo(() => {
  const proj = selectedProject();
  if (!proj) return [];
  const group = selectedGroup();
  return group === 'All' ? proj.commands : proj.commands.filter(c => c.group === group);
});

// The environment currently applied to command runs, or null if none.
const activeEnv = createMemo(() => {
  const { environments, activeId } = projectEnvs();
  return environments.find(e => e.id === activeId) || null;
});

const activeEnvVarCount = createMemo(() => activeEnv()?.vars?.length || 0);

let envTicket = 0;
let envProblem = '';

/** Loads the environments of a project into the store (empty on failure). */
async function loadProjectEnvs(projectId: string | null, fetch: (id: string) => Promise<ProjectEnvs>) {
  // The environments are saved back to the selected project, so only the
  // answer for the latest one may be shown.
  const ticket = ++envTicket;
  const show = (envs?: ProjectEnvs) => {
    if (ticket === envTicket) setProjectEnvs({ environments: envs?.environments || [], activeId: envs?.activeId || '' });
  };
  if (!projectId) return show();
  try {
    show(await fetch(projectId));
  } catch (err) {
    show();
    // Commands run without an environment then, which is worth saying once.
    if (String(err) !== envProblem) {
      envProblem = String(err);
      notify('Could not load environments: ' + envProblem);
    }
  }
}

/**
 * Loads the global settings. Fetchers are injected rather than imported so this
 * module stays free of the Wails global and testable in isolation, matching
 * loadProjectEnvs above.
 */
async function loadAppSettings(fetch: () => Promise<AppSettings>) {
  try {
    const s = await fetch();
    if (s) setAppSettings({ ...s, panels: s.panels || [] });
  } catch {
    // Settings are a convenience; the defaults above already apply.
  }
}

interface DashboardFetchers {
  metrics: (req: MetricsQuery) => Promise<MetricsResult>;
  frequency: (req: MetricsQuery) => Promise<FrequencyResult>;
  activity: (days: number) => Promise<ActivityHeatmap>;
}

interface DashboardOptions {
  groupBy: MetricGroupBy;
  rangeDays: number;
  heatmapDays?: number;
}

// Only the newest load may land: a year of samples must not overwrite the day
// picked after it because it answered later.
let dashTicket = 0;

/**
 * Loads everything the dashboard renders. Both requests are issued together so
 * one slow read does not stall the other.
 */
async function loadDashboard(fetchers: DashboardFetchers, opts: DashboardOptions) {
  const ticket = ++dashTicket;
  setDashLoading(true);
  setDashError('');

  const to = Math.floor(Date.now() / 1000);
  const from = to - opts.rangeDays * 86400;

  try {
    const [metrics, frequency, activity] = await Promise.all([
      // The memory profile bins its points by footprint, so more samples make
      // the frequency counts better rather than the chart denser — the default
      // point budget is the right one here.
      fetchers.metrics({ from, to, groupBy: opts.groupBy }),
      fetchers.frequency({ from, to, groupBy: opts.groupBy }),
      fetchers.activity(opts.heatmapDays ?? 365),
    ]);
    if (ticket !== dashTicket) return;
    setMetricsResult(metrics ?? null);
    setFrequencyResult(frequency ?? null);
    setActivityHeatmap(activity ?? null);
    setDashError(metrics?.error || frequency?.error || activity?.error || '');
  } catch (e) {
    if (ticket !== dashTicket) return;
    setMetricsResult(null);
    setFrequencyResult(null);
    setActivityHeatmap(null);
    setDashError(e instanceof Error ? e.message : String(e));
  } finally {
    if (ticket === dashTicket) setDashLoading(false);
  }
}

export type { EnvVar };

const runningCount = createMemo(() => {
  let count = 0;
  for (const [, s] of cmdState()) {
    if (s.running) count++;
  }
  return count;
});

function projectRunningCount(projectId: string): number {
  const proj = projects.find(p => p.id === projectId);
  if (!proj) return 0;
  const cs = cmdState();
  let count = 0;
  for (const cmd of proj.commands) {
    if (cs.get(runKey(proj.id, cmd.id))?.running) count++;
  }
  return count;
}

// Run state is kept by run key (lib/runKey), never by command id alone.
function getCmdState(key: string): CmdState {
  return cmdState().get(key) || { ...DEFAULT_CMD_STATE };
}

function updateCmdState(key: string, updater: Partial<CmdState> | ((prev: CmdState) => CmdState)) {
  setCmdState(prev => {
    const map = new Map(prev);
    const current = map.get(key) || { ...DEFAULT_CMD_STATE };
    const updated = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
    map.set(key, updated);
    return map;
  });
}

function getShortcutState(scId: string): ShortcutState {
  return shortcutState().get(scId) || { ...DEFAULT_SC_STATE };
}

function updateShortcutState(scId: string, updater: Partial<ShortcutState> | ((prev: ShortcutState) => ShortcutState)) {
  setShortcutState(prev => {
    const map = new Map(prev);
    const current = map.get(scId) || { ...DEFAULT_SC_STATE };
    const updated = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
    map.set(scId, updated);
    return map;
  });
}

export {
  projects, setProjects,
  selectedId, setSelectedId,
  selectedGroup, setSelectedGroup,
  cmdState, setCmdState, getCmdState, updateCmdState,
  shortcutState, setShortcutState, getShortcutState, updateShortcutState,
  listeners,
  sidebarWidth, setSidebarWidth,
  groupsWidth, setGroupsWidth,
  sidebarCollapsed, setSidebarCollapsed,
  groupsCollapsed, setGroupsCollapsed,
  editingCmd, setEditingCmd,
  previewingCmd, setPreviewingCmd,
  editingShortcut, setEditingShortcut,
  settingsProjectId, setSettingsProjectId,
  selectedProject, rowKey, visibleGroups, filteredCommands,
  runningCount, projectRunningCount,
  resourceStats, setResourceStats,
  searchQuery, setSearchQuery,
  spotlightOpen, setSpotlightOpen,
  highlightedCmd, setHighlightedCmd,
  maximizedCmd, setMaximizedCmd,
  projectEnvs, setProjectEnvs, loadProjectEnvs,
  envModalOpen, setEnvModalOpen,
  splashDone, setSplashDone,
  shortcutsModalOpen, setShortcutsModalOpen,
  aboutModalOpen, setAboutModalOpen,
  updateModalOpen, setUpdateModalOpen,
  updateState, setUpdateState, updateBusy,
  activeEnv, activeEnvVarCount,
  activeView, setActiveView,
  appMode, setAppMode,
  discoverySeed, setDiscoverySeed,
  discoveryMotion, setDiscoveryMotion,
  waterMotion,
  droneState, setDroneState,
  droneLaunch, launchDrone,
  droneVariant, droneFanClip, droneCrashClip,
  noDevicesOpen, setNoDevicesOpen,
  peers, setPeers, peerByName,
  sharePeer, setSharePeer,
  shareBusy, setShareBusy,
  shareError, setShareError,
  shareDone, setShareDone,
  shareStage, setShareStage,
  sharePin, setSharePin,
  openShareWith, pinAccepted,
  incomingConnect, setIncomingConnect,
  sendProgress, setSendProgress,
  recvProgress, setRecvProgress,
  resetShareState,
  incomingShare, setIncomingShare,
  incomingBusy, setIncomingBusy,
  incomingResult, setIncomingResult,
  incomingError, setIncomingError,
  settingsModalOpen, setSettingsModalOpen,
  scanModalOpen, setScanModalOpen,
  scanHits, setScanHits,
  appSettings, setAppSettings, loadAppSettings,
  dashGroupBy, setDashGroupBy,
  dashRangeDays, setDashRangeDays,
  metricsResult, setMetricsResult,
  frequencyResult, setFrequencyResult,
  activityHeatmap, setActivityHeatmap,
  dashLoading, setDashLoading,
  dashError, setDashError,
  loadDashboard,
};
