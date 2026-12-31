# yv

Wails v2 desktop app: a local dev command runner. Go backend, SolidJS +
TypeScript frontend, one webview. Projects hold groups of shell commands that
stream into per-row PTY terminals; devices on the same network find each other
over mDNS/libp2p and can share config or files. Builds for macOS, Linux and
Windows.

## What the product is for

The app is the runner. The thing being built is the **format**: `yv.yaml`, a
specification for a project's commands, committed to a repository beside the
code it builds — the way a `Makefile` or a `package.json` `scripts` block is.

A repo carrying a `yv.yaml` tells every machine that clones it what its commands
are. yv finds the file (a bounded folder scan, on a timer or on demand), shows
every command in it, and on import **replaces** the stored project with the same
`id` — so pulling a colleague's change updates your list, including the commands
they deleted. `docs/yv-yaml.md` is the specification; `docs/examples/yv.yaml` is
its executable half, parsed, validated and field-by-field asserted by
`internal/config/spec_test.go` on every test run. **A change to what the format
accepts is not done until that example and that doc change with it.**

What follows from being a specification rather than an app format:

- **The file is written by hand and arrives by `git clone`, so it is validated,
  never trusted.** `validateScanned` in `internal/config/scan.go` bounds every
  axis and rejects rather than repairs — a file quietly fixed is one whose author
  never learns it was wrong. Errors are reported per file, with a reason;
  dropping a bad file silently is the one outcome that teaches nobody anything.
- **Import never executes.** There is no setup hook and there will not be one.
  Import writes configuration; commands run when the user presses Run.
- **A scan never imports.** Nothing is written until the user presses Import in
  the review dialog, which shows the full text of every command, `preCommands`
  and `postCommands` included, and the folder of any that runs elsewhere.
- Keys are named by the **json** struct tags (see `toYAML`/`fromYAML`), so the
  whole app has one set of field names. Matching is case-insensitive, which is
  what keeps pre-1.0 exports (`workingdir`, `precommands`) readable.

## Where things are documented

| Doc | Covers |
|---|---|
| [docs/yv-yaml.md](./docs/yv-yaml.md) | **The `yv.yaml` specification** — every field, the id rule, scanning, trust |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | Project tree, tech stack, prerequisites, test/build/format commands, runtime config paths, versioning |
| [RELEASING.md](./RELEASING.md) | Release pipeline, signing keys, artifact table, troubleshooting |
| [FEATURES.md](./FEATURES.md) | User-facing behaviour |
| [docs/environments.md](./docs/environments.md) | Environment variable syntax and precedence |
| [docs/board.md](./docs/board.md) | The board file format; `docs/examples/board.yaml` is tested by Go and TS |

**Do not restate any of that here.** Below is orientation plus the things that
are not obvious from the code and would otherwise be re-broken.

## Working on this repo

```bash
make run            # wails dev (macOS);  make run-linux on Linux
make test           # test-go (with -race) + test-frontend
make fmt            # gofmt
cd frontend && bunx tsc --noEmit
```

Every PR needs a changeset (`bunx changeset`) — CI's `changeset` job blocks
without one, and a PR merged without it releases to nobody, silently.

### Code rules

These are the bar a change is reviewed against, not aspirations. The repo's
skills turn them into procedures: `yv-code-rules` (the checklist before
writing and before committing), `yv-tests` (table-driven unit tests and
integration tests, with templates and the jsdom traps) and `yv-webkit-check`
(verifying a board change in real WebKit, the app's engine).

**Clean code**
- One concern per file. Logic is pure functions in its own module
  (`render/`, `model/`, `sim/`, `replay/`, `internal/*`); components and
  `app.go` wrappers stay thin and call it. A branch growing in a component or
  a wrapper belongs in the module it calls.
- **No bloated files.** A file past ~400 lines is usually two things; split it
  along the seam before adding to it. Files already over that (`board/store.ts`,
  `BoardCanvas.tsx`, `SettingsModal.tsx`, `DiscoveryPanel.tsx`, the landscape
  art) are debt: do not add a new concern to one, and when a change there is
  substantial, move the part you touch out first, in its own commit.
- Follow the standard rules of each language: `gofmt` and the Go style guide
  (accept interfaces, return concrete types, wrap errors with `%w`, no
  package-level mutable state); TypeScript `strict`, no `any` outside the
  Wails boundary in `wails.ts`, no non-null `!` where a check reads as well.
- No dead code, no commented-out code, no speculative options. Names carry
  the what; a comment says why, or what would break.
- No new dependency for something a few lines do.

**Performance**
- The board's scene is rebuilt every animation frame. Anything it calls is a
  hot path: no per-frame allocation that can be cached, no work proportional
  to the whole board when the change is to one element, and caches keyed only
  on inputs that actually change (see the routing cache note under Board).
- SolidJS: read the narrowest signal; derive with `createMemo` (with `equals`
  where a new array means nothing changed) rather than recomputing in JSX;
  never read `s.board()` in an effect that should not rerun on every edit.
- Go: every loop over user-supplied input is bounded; every goroutine has an
  owner that stops it; no lock held across I/O the user can stall (dialogs,
  network).
- Measure before and after any change made for speed, and say what you
  measured in the commit body.

**Tests** — a change is not done without both kinds.
- **Unit tests are table-driven.** Go: `tests := []struct{ name string; … }`
  with `t.Run(tc.name, …)`, standard `testing` only (no testify). TS:
  `it.each` / `describe.each` over a typed case array, one row per behaviour.
- **Integration tests** cover every feature end to end: Go in the root package
  against a real `App` with `HOME`/`XDG_CONFIG_HOME` in `t.TempDir()`; the
  frontend in `*.int.test.ts(x)` with real PGlite, the real store and the
  DOM-overlay renderer, faking only Go.
- A bug fix lands with a test that fails without it; check that it does.
- Assert against literals, not values derived by the code under test.
- Anything WebKit-specific (pointer and drag behaviour, CSS that only
  `-webkit-` honours) is asserted in an integration test, because Chromium
  hides it.

### Branches, commits and PR titles

Branches: `<type>/<short-slug>` — `feat/downloads-page-redesign`,
`fix/windows-updater-path`, `chore/bump-docusaurus`.

PR titles follow the same `type emoji subject` shape as commits below —
`chore 🔧 add PR/issue templates`, not a free-form sentence — since GitHub
uses the PR title as the squash-merge commit subject.

Commits: Conventional Commits type, one gitmoji, a short imperative subject,
then a body that gives the why before the what/how:

```
feat ✨ short imperative subject

Why: the problem, report, or decision that prompted this change.

What/how: what actually changed, and anything a reviewer needs that isn't
obvious from the diff.
```

Types: `feat ✨` `fix 🐛` `docs 📝` `refactor ♻️` `test ✅` `chore 🔧`
`style 💄` `ci 👷` `revert ⏪` `perf ⚡`. A scope stays optional and sits
before the emoji (`fix(windows): 🐛 subject`) — use it when it narrows which
package or area changed.

## Shape of the system

`app.go` is a facade: every Wails-bound method is a thin wrapper that delegates
to an `internal/` package and returns a status string (`"ok"` or `"error: …"`;
the board component methods return `""` or the reasons) or a model. Logic does not live there — if a wrapper is growing a branch, the branch
belongs in the package it calls.

| Package | Owns |
|---|---|
| `internal/models` | every shared struct; the only package with no dependencies |
| `internal/config` | `projects.json`, YAML import/export, the `yv.yaml` scanner (`scan.go`), seen-hashes (`seen.go`), the import audit log (`history.go`) |
| `internal/settings` | `settings.json`, `Normalize`, `Validate`, change observers |
| `internal/runner` | PTY execution, stdin, pre/post commands |
| `internal/monitor` | CPU/RSS sampling of running commands |
| `internal/metrics` | append-only JSONL samples, retention |
| `internal/env` | `environments.json` (0600), colour validation |
| `internal/audio` | the user's own sound clips, read for the discovery view |
| `internal/share` | mDNS/libp2p discovery, connect-by-code, config and file transfer |
| `internal/updater`, `internal/updatesign` | check/download/verify/apply, signature format |
| `internal/atomicfile` | write-beside-fsync-rename; every config write goes through it |
| `internal/appendlog` | opens the append-only JSONL logs, ending a line a kill cut short |
| `internal/board` | the board file format (`Parse`, `Validate`, `Marshal`) and the PGlite snapshot store |
| `internal/jsonyaml` | YAML keyed by json tags; `config` and `board` both use it |

Background work is a goroutine started from `startup` — `startScanMonitor`
(`app_scan.go`), `startUpdateWatch` (`app_update.go`), the resource-stats and
fullscreen loops. Never a `setInterval` in the frontend.

The frontend calls Go through `frontend/src/wails.ts` and receives streamed
output as Wails events keyed by command *and* run —
`output:<key>:<runID>`, `done:<key>:<runID>`, `post-done:<key>:<runID>`
(see `frontend/src/lib/commands.ts`) — plus app-level
`resource-stats`, `scan:new`, and the update state event. State is plain SolidJS
signals in `store.ts`; there is no store framework and does not need to be one.

## Types

Shared structs live in `internal/models/models.go`. Root `models.go` re-exports
them as Go type aliases so Wails emits the TypeScript under the `main`
namespace. A new bound type needs an alias there and a mirror in
`frontend/src/types.ts`.

## Invariants and traps

### Config, scanning and import

- **`ApplyScanned` replaces by id; `ImportProjectsFromSlice` merges by id and
  skips.** They are deliberately separate functions, not one with a flag: the
  merge path is also where projects arriving from a nearby device land, and a
  peer on the network must never be able to overwrite a project. Both behaviours
  are pinned by tests so a later tidy-up cannot quietly unify them.
- `ApplyScanned` re-reads the files rather than trusting the parsed hits the
  caller holds — the review dialog can sit open for minutes and the disk is the
  truth.
- Every config write is `atomicfile` (temp file in the *target's* directory,
  fsync, rename), and every mutating `config.Store` method holds the mutex across
  its whole load → mutate → write cycle. `LoadProjects` deliberately takes no
  lock: atomic writes make a torn read impossible. The lock is never held across
  a file dialog.
- Duplicate command ids are rejected outright: two commands in one project
  sharing an id would cross-wire their output. Across projects they are normal
  (every repo has an `up`), so run state, events, stdin and Stop are keyed by
  project **and** command — `runner.Key` in Go, `lib/runKey.ts` in the
  frontend, which must build the same string. A command id on its own names
  nothing that is running. Metrics history keeps the plain command id.
- The walk is bounded on every axis (entries, depth, hits, file size, deadline)
  because the root is a folder the user picked — possibly `$HOME` or a network
  mount — and it runs unattended. Hitting a bound sets `Truncated` and says which
  one; returning partial results silently reads as "that project has no
  `yv.yaml`", the exact wrong conclusion.
- Pruning is `skipDirs` plus **every dot-directory**, which is what covers
  `.git`, `.gradle`, `.cxx`, `.build`, `.venv` without listing them. `WalkDir`,
  not `Walk`: `fs.SkipDir` prunes without descending and it does not follow
  symlinks, which is what makes cycle detection unnecessary.
- `scan-seen.json` is keyed on path → **content hash**, so an edited config is
  offered again. Declining counts as answered; only the Import button marks, so
  dismissing the dialog leaves the prompt to return. A hit that failed to parse
  has no hash and therefore never falls silent. The file is nag suppression, not
  state: every failure reading it is swallowed and means "nothing answered yet".
- `import-history.jsonl` is written **after** the config write, never before, and
  `appendImports` returns no error — a failed audit write must not fail, or
  appear to fail, an import that already landed. It is wired into all three
  paths (scan, file picker, peer share); a log covering one of three is worse
  than none, because it looks complete.

### Discovery and sharing

- **Never re-add `NSBonjourServices` / `NSLocalNetworkUsageDescription` to
  `build/darwin/Info*.plist` with `_yv-share`.** That key *restricts* rather
  than permits, and `share.ServiceTag` is a bare tag where Apple requires
  `_name._udp` — so the list matches nothing and the Mac stops both announcing
  and browsing. It broke Mac↔Linux discovery in both directions and was reverted
  (`1fe6a20`; see the CHANGELOG entry). Doing it properly means changing
  `ServiceTag`, which is a wire-format break and needs its own release.
- Measure before writing any firewall rule: `socketfilterfw --getglobalstate` on
  macOS, `Get-NetConnectionProfile` on Windows. The last attempt wrote rules for
  a firewall that turned out to be switched off.
- Two protocols, deliberately additive so a version skew loses only one:
  `ShareProto` `/yv/share/1.1.0` (config, gzip'd JSON) and `FileProto`
  `/yv/files/1.0.0` (files, streamed, length-prefixed, no gzip — the payloads
  are already compressed). Both route through the single `gate()` in
  `internal/share/transfer.go`; the connection check, the user's prompt and the
  response byte have one implementation, not two that drift.
- The connect code never crosses the wire — only `HashPIN(code)` does, so the
  receiving device *cannot* display it. That is the entire mechanism, and
  `TestConnectCodeNeverReachesTheReceiverInTheClear` guards it.
- In-flight transfers hold their peer alive (`beginTransfer` / `transferring` in
  `internal/share/node.go`). Without it `sweep` and `probe` reap a peer part way
  through a large transfer — an open stream is better evidence a device is there
  than a missing multicast packet is that it is not. The frontend keeps
  `sharePeer` on `peer:lost` while `shareBusy()` for the same reason.
- `share.Node` must not publish its context outside its mutex: a `sweepLoop` from
  a previous `Start` is still reading it, and Stop → Start is just leaving and
  re-entering the Discovery view. Each loop owns the context it was started with.
- Inbound filenames are hostile: `SafeName` in `internal/share/files.go`, applied
  again in `WriteFiles` because that is the last step before a path is written.
  Files land `0644` (no execute bit, whatever the extension) and get the
  quarantine xattr on macOS.

### Update and release

- The signature covers the SHA-256 of the **32 decoded bytes** of the artifact
  hash, not its 64-character hex spelling (`internal/updatesign`,
  `SigningDigest`). Sign the string instead and everything verifies against
  itself and against nothing else.
- Asset names are pinned as **literals** in `internal/updater/updater_test.go`,
  against what CI actually uploads — deriving them from `platformToken` would
  only prove the function agrees with itself. The Windows `.zip` must keep
  existing (the updater unpacks it; a running `.exe` cannot be overwritten in
  place) and `-setup.exe` must never match `pickAsset`.
- `publish: bunx changeset tag` in `release.yml` is load-bearing: without it the
  action logs one info line and exits 0, and no tag, release or build happens.
  The push needs `RELEASE_TOKEN`, not `GITHUB_TOKEN` — a tag pushed by the bot
  triggers nothing. The changesets action is pinned to a commit because v2
  renamed every input and Actions ignores unknown inputs silently.

### Frontend

- **The project store ignores direct writes.** `projects` is a Solid store:
  `p.name = x`, `p.shortcuts.push(…)` or `.splice` do nothing, silently, and
  setting a nested object *merges* into it, so a removed key stays. Change
  projects through `lib/projectEdits.ts` (`produce`). Shortcut create, edit
  and delete and Change Path did nothing from the SolidJS migration until this.
  Test such edits in a `*.int.test.tsx`: the node test projects load Solid's
  server build, where direct writes work.
- **A drag out of a dialog is a click on its backdrop** in every engine, and
  closed dialogs mid-typing. `lib/backdrops.ts` drops such clicks for all of
  them (`.modal-overlay`, `#spotlight-overlay`), so a new dialog only has to
  use one of those.
- **The page behind a dialog still takes focus**, and macOS does not Tab to
  buttons at all. `lib/keepTabIn.ts` keeps Tab inside the front dialog, found
  by the same two selectors.
- **A dialog holding typed work asks before dropping it**:
  `createDiscardGuard` (`lib/discardGuard.ts`) stops Escape (through
  `appKeys`) and outside clicks; Cancel closes without asking.
- **A key reaches every dialog's window listener**, whether another dialog is
  drawn over it or the other tab is hiding it (hidden, not unmounted). A
  dialog listens through `onDialogKey` (`lib/dialogs.ts`), which hears only
  while it is on top, and `appKeys` answers (`preventDefault`) an Escape that
  closes something, so nothing behind acts on it too.
- **`window.alert` and `confirm` show nothing on macOS**: Wails implements no
  dialog panel for its webview, so alert returns at once and confirm returns
  false. Messages go through `notify()` (`lib/notify.ts`).
- **Native dialogs from Go show your buttons on macOS only.** Windows and Linux
  draw Yes and No and answer `"Yes"`/`"No"`; waiting for `"Quit"` meant the app
  could not be quit while commands ran. Ask through `confirm` (`app_confirm.go`).
- CSS keyframes are cancelled by `prefers-reduced-motion` and the `.no-motion`
  class. **WAAPI / script animations are not** — `Drone.tsx` and `Splash.tsx`
  check both by hand, including a `matchMedia` listener since the OS setting can
  change while the app is open. Deliberate exemptions: the dinosaur roar and the
  drone burst are one-off responses to events, not ambient motion.
- Scenery drawn over the herd on the discovery map needs `pointer-events: none`.
  This has been a bug twice.
- `frontend/src/wails.ts` is typed against `types.ts`, **not** the generated
  `wailsjs/go/models.ts` — the generated file emits classes with a
  `convertValues()` member that plain object literals never satisfy.
- Env colours are written into inline `style` attributes, so they are validated
  on both sides (`env.ValidateColor`, `isValidColor`); an unvalidated value is a
  CSS-injection vector, and both test suites cover an injection attempt.
- Specificity trap in modals: `.modal-box input { width: 100% }` is a class plus
  an element, so it outranks a lone utility class whatever the source order. A
  narrow control has to name its ancestor
  (`.modal-box .settings-username-input`).

### Board

- **The board also ships as a web page** (`make web`,
  `specs/003-live-board`). What it needs from outside goes through the port
  `board/ports.ts`, answered by the Go bindings on the desktop and by
  `src/web/host.ts` in a browser, so a new binding needs both. Board code
  never imports `wails.ts` (only `BoardView` does): there is no `window.go`
  there. The Go rules are compiled to WebAssembly (`board/wasmapi`), so disk
  access and the logger stay in `!js` files of `internal/board`, or the
  module grows Sentry and `net/http`. A page cannot hold its own unload:
  anything unsaved must say so through `saveBeforeQuit`'s second argument.
  `<link rel="preload">` for PGlite's files made WebKit download each twice.
- **Two renderers, chosen by feature detection** (`render/detect.ts`). Chrome's
  HTML-in-Canvas exists only in Chromium; WKWebView and WebKitGTK don't have it,
  so macOS and Linux users get `DomOverlaySurface`. Both render the same
  `NodeCard` from the same `Scene` — a change made in only one surface is a bug
  on the platform you didn't test.
- **Every board drag is pointer events, never HTML5 drag-and-drop**, and
  every pointerdown that starts one calls `preventDefault`. WebKit never starts
  a native drag from a `<button draggable>` (the palette did nothing in the
  macOS/Linux app while working in Chrome), and an unprevented press on text
  starts a selection that cancels the pointer. Chrome hides both bugs, so the
  `.int.test` files assert the press is prevented.
  The canvas also cancels every `dragstart` and `selectstart` inside it
  (inputs excepted): a webview's own drag of a selection is a picture of
  everything selected, which reads as the whole level sliding.
- **One way to make a connection, two ways in.** A box's dot (levels view,
  Edit mode) and the canvas's Line tool (Edit mode, both views — bird's-eye
  has no dots) both go through `onConnectStart` in `BoardCanvas.tsx`, so a
  rule about what may connect lives there once. `tool` is store state and
  `setMode('view')` puts Line down: a tool held in View mode would turn a
  click into a line.
- **PGlite runs in memory; durability is the Go snapshot**, not IndexedDB.
  IndexedDB is tied to the page origin, which differs between `wails dev` and the
  packaged app, and WebKit may evict it. Every change schedules a debounced
  `dumpDataDir` → `SaveBoardSnapshot` (atomicfile); an unreadable snapshot is
  moved aside with a notice, never silently replaced. That includes one Go
  reads but PGlite will not open (a newer build's schema): `bootBoard` starts
  empty and `setAsideFirst` has Go move the file aside before that session's
  first save — an older build must never overwrite a newer one's boards.
  Nothing in the webview gets to finish once the window goes, so
  `OnBeforeClose` holds the quit (`app_quit.go`) until the frontend has run
  its `saveBeforeQuit` savers; anything else kept unsaved there registers one.
- **The snapshot is the whole data directory**, so whatever Postgres would
  clean up in the background has to be done by hand: `dumpBoardDb` runs
  `VACUUM` and `CHECKPOINT` first (without them it doubled in a few hours of
  editing), and gzips in slices because WebKit compresses on the UI thread.
  The 1MB WAL segment settings are for new databases only: forced onto a
  restored 16MB one, PGlite does not open it.
- **Only `db/` writes SQL** — a board's contents in `repo.ts`, the folders it
  is filed in in `folders.ts` — and migrations in `db/migrations.ts` are
  append-only: an edited migration never runs on a database that already has it.
  `boards.folder_id` is nullable because `saveBoard`'s upsert names no folder
  and Postgres checks NOT NULL before it sees the row is already there.
- **A component's drawn version is the board itself**; its other versions are
  whole on the box (`versions`, jsonb in PGlite), taken out and put back by
  `model/versions.ts`. So a new id comes from `takenIds`, never from the
  board's lists, or it can collide with a stored one and Go refuses the file.
  Stored workflows have no row, which is why `runs` has no foreign key to
  them and `saveBoard` deletes runs itself. Go (`internal/board/versions.go`)
  checks every stored version as if it were drawn.
- **User scripts run only in the simulation worker**, never on import, and the
  host terminates a worker that hangs. `@vitest/web-worker` runs workers on the
  test's own thread, so a runaway-script test there hangs the suite; that path is
  tested with fake workers in `sim/host.test.ts`.
- Catalog default transforms are **copied at placement**, not looked up at
  replay, so a board file says everything it does. That is also what lets a
  board using `custom.*` components (the user's own, stored by
  `board.ComponentStore` outside any board) work on a machine without them.
- **Icons are drawn only through `<img src>`**, never inlined as markup: that
  is what makes a user's uploaded SVG inert. Go also refuses SVGs with script,
  handlers, `foreignObject`, DOCTYPE or outside links (`CheckIcon`).
- The bundled AWS icons are **CC BY-ND — never edit the files**; a dark logo
  gets a CSS plate (`PLATED` in `catalog/icons.ts`) instead of a recolour.
  `frontend/scripts/fetch-board-icons.mjs` is the only place that knows where
  icons come from; files are named by catalog id, so swapping the source is a
  change to that script alone. yv's own line-art icons (devices, the user)
  live in `frontend/scripts/board-icons/` and the script copies them — the
  script empties `catalog/icons/` first, so a file added there by hand is
  lost on the next run.
- **Designs are referenced by id, never copied.** A component's `design`
  names a row in PGlite's `designs` table and the catalog draws it as it is
  now (`setDesignIcons`). Go cannot see that table, so it checks only the id's
  shape. A design doc is sanitised on save *and* on load (`sanitizeDoc`) — the
  snapshot is a file. The editor is plain SVG + pointer events on purpose: no
  HTML-in-Canvas and no clipboard, so it is identical on WebKitGTK.
- **Bird's-eye positions are their own, never x/y** (`render/nested.ts`):
  stored x/y are per level and frames grow to hold children, so each level is
  re-laid by the board's `layout` preset, and a box dragged there keeps
  `birdsEye`, relative to its parent frame's *content* (`NestedBox.offset`
  is exactly what a drag stores). Writing a bird's-eye drag into x/y would
  scramble the Levels view; the two arrangements must stay independent.
  The same holds for a component dropped from the palette in bird's-eye:
  the canvas hands the store a `Drop` naming the innermost frame and the
  point inside its content (that is the new box's `birdsEye`), and its x/y
  are a free spot on its level (`freeSpot`), never derived from that point.
- **`bus` arrows are bent arrows that share a trunk on purpose**
  (`render/bus.ts`): they are kept out of `nudge` (which would spread the
  trunk apart again), an arrow that cannot join a bus falls back to the bent
  route, and `editOf` hands a bus arrow to the editor as `orthogonal`, so
  dragging a run makes that one arrow hand-drawn and it leaves the bus.
- **Auto arrange (ELK) is an action, never a layout preset**: ELK is async
  and loaded on demand (`autoArrange.ts`), the scene is built every frame.
  It writes x/y per level, flat (an expanded box already pushes its
  neighbours), or `birdsEye` from one nested graph.
- **A box expanded in place (levels view) is drawn where it is not stored**
  (`render/expand.ts`): an open box becomes a frame round its children and
  pushes the boxes beyond it aside, on screen only. A drag therefore starts
  from `SceneNode.offset` (the stored x/y), never from `rect`, and a palette
  drop maps back through `levelPoint`. Which boxes are open is view state in
  the store (`openBoxes.ts`), never in the board file; bird's-eye ignores it.
  An open frame keeps the content origin it was opened with: normalising to
  the children's current top-left cancels a drag of the leftmost child. A
  palette drop picks its level by the pointer but maps the card's top-left,
  and a top-left inside a push gap snaps to a side of it (`unpush`).
- **Arrows are polylines in every style** (`render/route.ts`): painting, the
  arrowhead, labels, hit-testing and a packet in flight all walk
  `SceneEdge.points`, never the a→b chord. Routing is cached by geometry
  because the scene rebuilds every animation frame — keep anything
  per-frame (progress, lit lanes, selection) out of the routing inputs or
  the cache never hits — but an arrow's own `edgeStyle` *is* a routing
  input and is in the key, or a reshaped arrow keeps its old path. A relation's `color` lands in an inline style (the
  legend), so it is validated as #rgb/#rrggbb in Go and in `updateRelation`.
  Box colours (`fill`/`stroke`, and `fillComponents`' kind colours) are inline styles too: validated
  in Go, in the edit ops, and again in `render/boxColors.ts`, the only place
  that turns them into CSS.
  A hand-drawn `route` is relative (pinned ends as side + fraction, corners
  from the boxes' midpoint) so it survives the boxes moving; editing
  (`render/connector.ts`) works on absolute controls and converts back with
  `routeOf` on every pointer move, one coalesced undo per drag.
- The simulation worker has its own copy of the registry and no list of the
  user's components; their latencies travel with each run
  (`SimOptions.latencies`).

### Data

- Secrets live in `environments.json` (mode 0600), deliberately a separate file
  from `projects.json` so no export, share or committed `yv.yaml` can carry them.
  Deleting a project deletes its environments.
- A `projects.json` or `environments.json` that cannot be read is never written
  over: loading returns the error and every writer loads first. Treating it as
  empty once replaced every project with a sample on the next save.
- New `models.Settings` fields keep zero-value-means-default — which is why the
  field that persists is `SoundMuted` rather than a sound-enabled flag, and why
  an empty `ScanDir` means scanning is off. Upgrading must never start walking
  someone's disk on its own; scanning is opted into.

### Art

The discovery map and the splash boar are pure functions in
`frontend/src/lib/landscape/*`, `drone.ts` and `boar.ts`, each with seeded tests
and dense in-file rationale. Read the file rather than a summary. Note that the
tests prove the geometry is well-formed, not that it looks like anything — five
drawings were thrown away and no test caught any of them, so a visual change has
to be looked at in the running app.

## Not verified

- The Windows apply path (`internal/updater/apply_windows.go`) compiles and its
  portable half is tested, but it has never been executed.
- The AppImage recipe was built and run on arm64 only; the x86_64 appimagetool
  download is unproven.
