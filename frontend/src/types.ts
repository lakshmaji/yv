export interface Project {
  id: string;
  name: string;
  workingDir: string;
  groups: string[];
  groupPaths?: Record<string, string>;
  commands: CommandConfig[];
  shortcuts?: Shortcut[];
  labelBgColor?: string;
  labelTxColor?: string;
}

export interface CommandConfig {
  id: string;
  label: string;
  command: string;
  group: string;
  workingDir?: string;
  interactive?: boolean;
  preCommands?: string[];
  postCommands?: PostCommand[];
  /** Free-text markdown notes, documentation only. Rendered at display time. */
  description?: string;
}

export interface PostCommand {
  command: string;
  timeout?: number;
}

export interface Shortcut {
  id: string;
  name: string;
  commandIds: string[];
}

export interface EnvVar {
  key: string;
  value: string;
  secret?: boolean;
}

export interface Environment {
  id: string;
  name: string;
  bgColor?: string;
  textColor?: string;
  vars?: EnvVar[];
}

export interface ProjectEnvs {
  environments: Environment[];
  activeId: string;
}

export interface CommandResult {
  exitCode: number;
  error?: string;
}

export interface CmdState {
  lines: string[];
  collapsed: boolean;
  exitCode: number | null;
  stopped: boolean;
  running: boolean;
  trimmedCount: number;
  /** When the current run was handed to Go, and how long the last one took. */
  startedAt?: number;
  tookMs?: number;
}

export interface ShortcutState {
  running: boolean;
  finalState: 'ok' | 'failed' | null;
  steps: Record<number, 'running' | 'ok' | 'failed' | 'skipped'>;
}

export interface ResourceStats {
  appRss: number;
  appCpu: number;
  totalCmdRss: number;
  totalCmdCpu: number;
  commands: ProcessStats[];
}

export interface ProcessStats {
  /** The run's key (lib/runKey); cmdId alone names it in every project. */
  key: string;
  cmdId: string;
  label: string;
  projectId?: string;
  group?: string;
  rss: number;
  cpu: number;
}

// --- global settings ---

/** Dashboard sections the user can show or hide. */
export type PanelId = 'stats' | 'memory' | 'frequency' | 'activity';
/** The Board tab's collapsible panels; Go's settings.BoardSides, same order. */
export type BoardSide = 'left' | 'right' | 'bottom';

// --- folder scanning ---

/** One yv.yaml the scanner found. */
export interface ScanHit {
  path: string;
  dir: string;
  /** sha256 of the file. Empty when the file could not be read. */
  hash: string;
  project: Project;
  /** A stored project already has this id, so importing replaces it. */
  exists: boolean;
  /** This exact file has already been reviewed — nothing has changed on disk. */
  unchanged?: boolean;
  existingCommands?: number;
  /** Why this file cannot be imported. Set means the row is not selectable. */
  error?: string;
  /** Commands discarded as unusable in an otherwise valid file. */
  dropped?: number;
}

export interface ScanResult {
  hits: ScanHit[];
  /** Why the walk stopped early. Empty means it completed. */
  truncated?: string;
  elapsedMs: number;
  scanned: number;
}

export interface ImportRecord {
  at: string;
  source: string;
  path: string;
  projectId: string;
  projectName: string;
  action: string;
  commands: number;
}

export interface AppSettings {
  schemaVersion: number;
  metricsEnabled: boolean;
  retentionDays: number;
  panels: PanelId[];
  /** Board tab panels folded away. Empty or missing shows them all. */
  boardCollapsed?: BoardSide[];
  /** Hides the bottom bar, and stops the measuring unless metrics are on. */
  statusBarHidden?: boolean;
  /**
   * What this device calls itself to nearby peers. Optional — empty means the
   * machine's hostname. It seeds the peer's dinosaur and its roar on the other
   * end's Discovery map, so it is an identity rather than a caption.
   */
  username?: string;
  /** Inverted on purpose: the Go zero value must mean the default, and roars are on. */
  soundMuted: boolean;
  /** The user's own sound files. Empty means the dinosaurs are silent. */
  audioClips?: string[];
  /**
   * Stops the sea and the rivers moving. Inverted for the same reason as
   * `soundMuted`, and separate from the toolbar's Motion toggle: that one is a
   * per-session switch over the whole map, this is a persisted preference about
   * the one layer that never stops.
   */
  waterStill?: boolean;
  /**
   * Which airframe the Discovery view sends out, by id. Empty — the default —
   * means the first of the fleet, and so does an id this build doesn't know.
   */
  droneVariant?: string;
  /**
   * The user's own clip for the rotor hum, looped while a drone is patrolling.
   * Empty means silent: no audio ships with the app, as with the roars.
   */
  droneFanClip?: string;
  /** Played once when a drone bursts after an empty sweep. Empty means silent. */
  droneCrashClip?: string;
  /** Folder searched for committed yv.yaml files. Empty means scanning is off. */
  scanDir?: string;
  /** How often to rescan, in minutes. 0 means never. */
  scanInterval?: number;
}

// --- peer sharing ---

/**
 * A nearby yv instance.
 *
 * `name` is the peer's hostname and doubles as its identity on the Discovery
 * map: `randomDino` seeds off the name, so a device always draws the same
 * dinosaur. `id` is carried separately because two laptops can share a hostname
 * and because a clicked dinosaur only knows its own name.
 */
export interface PeerInfo {
  id: string;
  name: string;
  /** Always true — every connection is gated by a code. Kept so an older peer
      that answers false is still read truthfully rather than assumed open. */
  pinRequired: boolean;
}

/**
 * Bytes moved so far on a file transfer, throttled by the sender.
 *
 * `total` is what the offer promised, so a bar can be drawn before the first
 * byte lands. Config transfers do not report progress — they are small enough
 * that a bar would flash and vanish.
 */
export interface ShareProgress {
  transferId: string;
  direction: 'send' | 'receive';
  bytes: number;
  total: number;
}

/** A nearby device asking to connect, awaiting the code it is reading out. */
export interface IncomingConnect {
  requestId: string;
  peerId: string;
  fromName: string;
}

/**
 * What a share carries. 'app' and 'project' are config; 'files' is whatever the
 * user picked off their own disk, and is the only scope that lands outside the
 * app's own storage.
 */
export type ShareScope = 'app' | 'project' | 'files';

/** An inbound offer awaiting the user's accept or decline. */
export interface IncomingShare {
  transferId: string;
  fromName: string;
  scope: ShareScope;
  projectName?: string;
  projectCount: number;
  /** Present on a 'files' offer, so the prompt can name what is being sent. */
  fileNames?: string[];
  totalBytes?: number;
}

// --- metrics ---

export type MetricKind = 'memory' | 'cpu';
export type MetricGroupBy = 'command' | 'project' | 'group';

export interface MetricsQuery {
  from: number; // unix seconds, inclusive
  to: number; // unix seconds, exclusive
  groupBy: MetricGroupBy;
  resolution?: number; // seconds per bucket; omit for auto
  maxPoints?: number;
  projectId?: string;
  group?: string;
  cmdIds?: string[];
  maxSeries?: number;
}

export interface MetricsPoint {
  t: number;
  n: number;
  rssAvg: number;
  rssPeak: number;
  cpuAvg: number;
  cpuPeak: number;
}

export interface MetricsSeries {
  key: string;
  label: string;
  /** The project of a series that is one command. */
  project?: string;
  points: MetricsPoint[];
  peakRss: number;
  peakCpu: number;
}

export interface MetricsResult {
  from: number;
  to: number;
  resolution: number;
  groupBy: MetricGroupBy;
  series: MetricsSeries[];
  seriesOmitted: number;
  error?: string;
}

export interface FrequencyPoint {
  t: number;
  count: number;
}

export interface FrequencySeries {
  key: string;
  label: string;
  project?: string;
  points: FrequencyPoint[];
  total: number;
}

export interface FrequencyResult {
  from: number;
  to: number;
  resolution: number;
  groupBy: MetricGroupBy;
  series: FrequencySeries[];
  total: number;
  seriesOmitted: number;
  error?: string;
}

export interface ActivityDay {
  date: string; // 'YYYY-MM-DD', local
  total: number;
  success: number;
  fail: number;
  stopped: number;
  durMs: number;
}

export interface ActivityHeatmap {
  from: string;
  to: string;
  days: ActivityDay[];
  max: number;
  total: number;
  error?: string;
}

export interface MetricsStorageInfo {
  enabled: boolean;
  files: number;
  bytes: number;
  oldestDay?: string;
  dir: string;
}

/**
 * Stage of an update check or install. Mirrors models.UpdateStatus in
 * internal/models/models.go, which is the enforcement point — this is only the
 * wire shape.
 */
export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'current'
  | 'manual'
  | 'dev'
  | 'failed';

/**
 * The whole of what the update dialog renders.
 *
 * One struct for every stage rather than a payload per event, so the dialog
 * never has to keep its own copy of what the last one said — two sources for
 * one piece of state is how a progress bar ends up outliving its download.
 */
export interface UpdateState {
  status: UpdateStatus;
  /** The running build's version, or "dev". */
  current: string;
  /** The available version, when there is one. */
  version?: string;
  /** Release notes, as written in the changeset that produced them. */
  notes?: string;
  downloaded?: number;
  /** 0 when the release published no size — draw an indeterminate bar. */
  total?: number;
  /** Written for the person reading it; show it verbatim. */
  message?: string;
  /**
   * False when this install shape cannot replace itself — a .deb, a tarball, a
   * translocated bundle. Offer the release page rather than a download.
   */
  canSelfUpdate: boolean;
}

// ── yv board ──────────────────────────────────────────────────────────────
//
// Mirrors internal/models/board.go: the exchange format for export, import
// and the Wails bridge. The working copy lives in PGlite (src/board/db).

/** C4 abstraction levels, outermost first. */
export type C4Level = 'context' | 'container' | 'component' | 'code';

export type OpName =
  | 'setHeader'
  | 'removeHeader'
  | 'setField'
  | 'removeField'
  | 'setMeta'
  | 'authCheck'
  | 'cacheLookup'
  | 'route'
  | 'fanOut'
  | 'enqueue'
  | 'delay'
  | 'fail'
  | 'respond'
  | 'rateLimit'
  | 'skip'
  | 'log';

export interface TransformOp {
  op: OpName;
  args?: Record<string, unknown>;
}

/** Changes a packet as it passes the scope it is attached to. */
export interface Transform {
  id: string;
  name?: string;
  /** Zero value means enabled, so a hand-written file can leave it out. */
  disabled?: boolean;
  /** JS expression over `packet`, `headers`, `body`, `meta`; the transform runs only when truthy. */
  when?: string;
  ops?: TransformOp[];
  /** JS function body `(packet, ctx) => packet`; runs only in the simulation worker. */
  script?: string;
}

export interface BoardElement {
  id: string;
  parentId?: string;
  level: C4Level;
  catalogId?: string;
  name: string;
  description?: string;
  technology?: string;
  props?: Record<string, unknown>;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /**
   * Where the user moved this box in the bird's-eye view, relative to the
   * top-left of its parent frame's contents. Absent: the layout places it.
   */
  birdsEye?: { x: number; y: number };
  /** This box's own colours, #rgb or #rrggbb (fill: or 'transparent'); absent uses the board's fill, then the theme's. */
  fill?: string;
  stroke?: string;
  /** Absent means 'round'. */
  corners?: Corners;
  transforms?: Transform[];
  /** The name of the version drawn; absent is "version 1". */
  versionName?: string;
  /**
   * Every version, oldest first: the drawn one by name only, the others with
   * what they hold. Absent until there is a second one.
   */
  versions?: ComponentVersion[];
}

/**
 * One version of a box: its details, what is inside it, the connections it
 * makes and the workflows that start inside.
 */
export interface ComponentVersion {
  name: string;
  /** Absent for the drawn version, whose details are on the box. */
  component?: VersionedComponent;
  elements?: BoardElement[];
  relations?: BoardRelation[];
  workflows?: Workflow[];
}

/** What a version keeps of the box itself; its id, parent, level and position are shared. */
export type VersionedComponent = Pick<BoardElement, 'name' | 'description' | 'technology' | 'catalogId' | 'props' | 'fill' | 'stroke' | 'corners' | 'transforms'>;

/** A box's fill and border colour, each #rgb or #rrggbb. */
export interface BoxColors {
  fill?: string;
  stroke?: string;
}

export interface BoardRelation {
  id: string;
  from: string;
  to: string;
  protocol?: string;
  /** Empty means synchronous. */
  mode?: '' | 'async';
  label?: string;
  /**
   * Subscribers of a fan-out that share a group compete for each message:
   * one of them gets it, like a NATS queue group or a Kafka consumer group.
   */
  group?: string;
  /** The arrow as the user drew it, instead of the automatic route. */
  route?: BoardRoute;
  /** The arrow's colour, #rgb or #rrggbb; overrides the protocol colour. */
  color?: string;
  /** Absent is thin. */
  strokeWidth?: StrokeWidth;
  /** Absent is dashed when async, else solid. */
  strokeStyle?: StrokeStyle;
  /** This arrow's shape; absent is the board's. */
  edgeStyle?: EdgeStyle;
  /** Absent is none. */
  startHead?: ArrowHead;
  /** Absent is a triangle. */
  endHead?: ArrowHead;
  transforms?: Transform[];
}

export type StrokeWidth = 'bold' | 'extra';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type ArrowHead = 'none' | 'arrow' | 'triangle' | 'dot' | 'bar';

export interface Packet {
  kind?: 'request' | 'response' | 'message' | 'event';
  protocol?: string;
  headers?: Record<string, string>;
  body?: unknown;
  meta?: Record<string, unknown>;
}

export interface Workflow {
  id: string;
  name: string;
  entry: string;
  request: Packet;
  seed?: number;
  transforms?: Transform[];
}

/** How a box's corners, and its icon's, are drawn. */
export type Corners = 'round' | 'sharp';
/** A box with its icon in the corner, or the icon itself with the name underneath. */
export type NodeStyle = 'card' | 'icon';
/** How the bird's-eye view arranges each group's children. Absent means 'grid'. */
export type BoxSide = 'left' | 'right' | 'top' | 'bottom';

/** Where an arrow meets a box: a side and how far along it (0 top/left … 1). */
export interface BoardPort {
  side: BoxSide;
  at: number;
}

/**
 * An arrow routed by hand. `via` are its corners (bent) or waypoints
 * (straight, curved), each an offset from halfway between the two boxes'
 * centres, so the route moves with the boxes.
 */
export interface BoardRoute {
  from?: BoardPort;
  to?: BoardPort;
  via?: { x: number; y: number }[];
}

export type BoardLayout = 'grid' | 'layered-lr' | 'layered-tb';
/** How connections are drawn. Absent means 'straight'. */
export type EdgeStyle = 'straight' | 'orthogonal' | 'curved' | 'bus';
/** 'protocol' (absent): each protocol its colour; 'plain': only relations that set one. */
export type EdgeColors = 'protocol' | 'plain';

export interface Board {
  id: string;
  name: string;
  description?: string;
  version: number;
  /** How boxes are drawn; absent means 'card'. */
  nodeStyle?: NodeStyle;
  layout?: BoardLayout;
  edgeStyle?: EdgeStyle;
  edgeColors?: EdgeColors;
  /** Fill every box that holds no other boxes with its component's own colour. */
  fillComponents?: boolean;
  elements: BoardElement[];
  relations: BoardRelation[];
  /** Apply to every hop of every workflow on the board. */
  transforms?: Transform[];
  workflows?: Workflow[];
}

/** The PGlite data directory as base64 gzip'd tar. */
export interface BoardSnapshot {
  data: string;
  /** Set when the stored snapshot was unusable and moved aside. */
  notice?: string;
}

/**
 * A palette component the user made. Stored by Go in the yv config folder,
 * not in any board: a board only names it, as catalogId `custom.<id>`.
 */
export interface CustomComponent {
  /** a-z 0-9 -, at most 48; the catalog id is `custom.<id>`. */
  id: string;
  label: string;
  badge?: string;
  kind: string;
  level: C4Level;
  category?: string;
  description?: string;
  protocols?: string[];
  latencyMs?: number;
  holds?: boolean;
  defaults?: Transform[];
  /** Stored icon file name, `<sha256>.<ext>`. */
  icon?: string;
  /** Id of a drawn design (board database) used as the picture instead. */
  design?: string;
  /** The icon as a data: URL; filled in when listed, never stored. */
  iconUrl?: string;
}

/** The outcome of choosing an icon. All empty means the user cancelled. */
export interface IconPick {
  icon?: string;
  url?: string;
  error?: string;
}

/** No path and no errors means the user cancelled. */
export interface BoardImportResult {
  path?: string;
  board?: Board;
  errors?: string[];
}
