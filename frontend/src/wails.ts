// Bound Go methods are typed against the interfaces in types.ts, which mirror the
// JSON wire format. The generated wailsjs classes are deliberately not used here:
// they carry a convertValues() member that plain object literals can never satisfy.
import type {
  Project,
  CommandConfig,
  ResourceStats,
  ProjectEnvs,
  AppSettings,
  BoardSide,
  MetricsQuery,
  MetricsResult,
  FrequencyResult,
  ActivityHeatmap,
  MetricsStorageInfo,
  PeerInfo,
  ShareScope,
  UpdateState,
  ScanHit,
  ScanResult,
  ImportRecord,
  Board,
  BoardSnapshot,
  CustomComponent,
  IconPick,
  BoardImportResult,
} from './types';

interface WailsRuntime {
  EventsOn(event: string, callback: (...args: any[]) => void): () => void;
  EventsEmit(event: string, ...args: any[]): void;
  // Opens a URL in the system browser. Wails injects this; only the type was
  // missing. It accepts http(s) only — a file:// path is refused, which is why
  // openfolder_*.go shells out to the platform opener instead.
  BrowserOpenURL(url: string): void;
  // The window's own buttons, for the platform that draws them here.
  WindowMinimise(): void;
  WindowToggleMaximise(): void;
  /** Goes through OnBeforeClose, so running commands are still asked about. */
  Quit(): void;
  // Through Go, since the webview's own clipboard needs permission it may not
  // grant. Resolves false if nothing was copied.
  ClipboardSetText(text: string): Promise<boolean>;
}

interface GoApp {
  /**
   * The version this binary was linked with. "dev" for any build that skipped
   * the Makefile, which is a value the About dialog shows verbatim rather than
   * hiding — knowing you are on a dev build is the point.
   */
  GetAppVersion(): Promise<string>;

  // ── Updates ───────────────────────────────────────────────────────────
  //
  // Check and Download return "ok" or "error: …" immediately and do their work
  // in the background; the answer that matters arrives as an "update:state"
  // event. That listener lives in App.tsx rather than in the dialog, so the
  // startup check is not lost when the dialog is shut.

  /** The last published state, for a dialog that has just opened. */
  GetUpdateState(): Promise<UpdateState>;
  CheckForUpdates(): Promise<string>;
  DownloadUpdate(): Promise<string>;
  /**
   * Installs the pending download and restarts. Only returns on failure, or
   * "cancelled" if the user backed out of stopping their running commands.
   */
  RestartToUpdate(): Promise<string>;
  /** Opens the releases page — the answer for an install that cannot update itself. */
  OpenReleasePage(): Promise<string>;

  LoadProjects(): Promise<Project[]>;
  SaveProjects(projects: Project[]): Promise<string>;
  ExecuteCommand(cmd: CommandConfig, workingDir: string, runID: string, projectID: string): Promise<string>;
  StopCommand(key: string): Promise<string>;
  FlushDone(): Promise<void>;
  StopAllCommands(): Promise<void>;
  GetRunningCommands(): Promise<string[]>;
  GetResourceStats(): Promise<ResourceStats>;
  CheckPath(path: string): Promise<boolean>;
  PickFolder(): Promise<string>;
  ExportProjects(): Promise<string>;
  ExportProject(id: string): Promise<string>;
  ImportProjects(): Promise<string>;
  ImportProject(): Promise<string>;
  ScanForConfigs(root: string): Promise<ScanResult>;
  ApplyScanned(paths: string[]): Promise<string>;
  MarkScanSeen(hits: ScanHit[]): Promise<string>;
  GetImportHistory(limit: number): Promise<ImportRecord[]>;
  UpdateProject(id: string, name: string, dir: string, labelBgColor: string, labelTxColor: string): Promise<string>;
  SendInput(key: string, text: string): Promise<string>;
  GetEnvironments(projectId: string): Promise<ProjectEnvs>;
  SaveEnvironments(projectId: string, envs: ProjectEnvs): Promise<string>;
  DeleteEnvironments(projectId: string): Promise<string>;

  GetSettings(): Promise<AppSettings>;
  SaveSettings(settings: AppSettings): Promise<string>;
  /** Persists the Board's folded panels and nothing else. "ok" or "error: …". */
  SaveBoardCollapsed(sides: BoardSide[]): Promise<string>;
  /** Native multi-select picker for sound files. Empty when cancelled. */
  PickAudioClips(): Promise<string[]>;
  /** A clip as a data URL the webview can play, or an "error: …" string. */
  GetAudioClip(path: string): Promise<string>;
  GetMetrics(req: MetricsQuery): Promise<MetricsResult>;
  GetUsageFrequency(req: MetricsQuery): Promise<FrequencyResult>;
  GetActivityHeatmap(days: number): Promise<ActivityHeatmap>;
  ClearMetrics(): Promise<string>;
  GetMetricsStorageInfo(): Promise<MetricsStorageInfo>;
  /** Starts mDNS discovery. Idempotent — safe to call on every view mount. */
  StartDiscovery(): Promise<string>;
  /** Takes this instance off the network. */
  StopDiscovery(): Promise<string>;
  /** Peers already known, for a view that mounts after discovery started. */
  GetPeers(): Promise<PeerInfo[]>;
  /** The hostname peers see when no username is set — the field's placeholder. */
  GetDefaultDeviceName(): Promise<string>;
  /** A fresh connection code to read out. Generated locally, no network. */
  NewConnectionCode(): Promise<string>;
  /**
   * Asks a peer to connect, blocking until their user types the code. Only the
   * code's hash crosses the wire. "ok" or "error: …".
   */
  ConnectToPeer(peerID: string, code: string): Promise<string>;
  /** Submits a typed code. "ok", "expired", or "wrong: <attempts left>". */
  AnswerConnectRequest(requestID: string, code: string): Promise<string>;
  /** Refuses a pending connection request. */
  DeclineConnectRequest(requestID: string): Promise<string>;
  /** Closes a connection accepted earlier, so that device must ask again. */
  CancelConnect(code: string): Promise<string>;
  DisconnectPeer(peerID: string): Promise<string>;
  /** Offers config to a peer and streams it on acceptance. "ok" or "error: …". */
  InitiateShare(peerID: string, scope: ShareScope, projectID: string): Promise<string>;
  /** Native multi-select picker for files to send. Empty when cancelled. */
  PickFilesToShare(): Promise<string[]>;
  /** Opens the folder received files land in, creating it if needed. */
  ShowReceivedFiles(): Promise<string>;
  /** Sends files off this machine's disk to a peer. "ok" or "error: …". */
  InitiateFileShare(peerID: string, paths: string[]): Promise<string>;
  /** Delivers the user's decision to a waiting inbound transfer. */
  RespondToShare(transferID: string, accept: boolean): Promise<string>;

  // ── yv board ──────────────────────────────────────────────────────────
  //
  // The board database is PGlite in the webview; Go keeps its durable
  // snapshot and the YAML file boundary, where validation lives.

  /** The stored PGlite data directory, or empty data for a fresh database. */
  LoadBoardSnapshot(): Promise<BoardSnapshot>;
  /** Replaces the stored data directory. "ok" or "error: …". */
  SaveBoardSnapshot(b64: string): Promise<string>;
  /** Moves the stored snapshot aside, for a session that could not open it.
   *  The notice to show, "" when there was none; rejects if it cannot move. */
  SetAsideBoardSnapshot(reason: string): Promise<string>;
  /** Asks for a board file and returns it validated, never stored. */
  ImportBoard(): Promise<BoardImportResult>;
  /** Asks where to save and writes YAML. The path, or "" when cancelled. */
  ExportBoard(board: Board): Promise<string>;
  /** The user's own palette components, icons inlined as data: URLs. */
  ListBoardComponents(): Promise<CustomComponent[]>;
  /** Adds or replaces by id. "" on success, else one reason per line. */
  SaveBoardComponent(c: CustomComponent): Promise<string>;
  /** "" on success, else the reason. */
  DeleteBoardComponent(id: string): Promise<string>;
  /** Asks for an image, checks and stores it. All empty when cancelled. */
  PickBoardComponentIcon(): Promise<IconPick>;
}

export type { GoApp };

export const go: GoApp = (window as any)['go']['main']['App'];
export const runtime: WailsRuntime = (window as any).runtime;
