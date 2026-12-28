# yv

## 0.6.0

### Minor Changes

- [#41](https://github.com/lakshmaji/yv/pull/41) [`4a9d135`](https://github.com/lakshmaji/yv/commit/4a9d135ca90d86a53d33195c3bfa58d96090e662) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: arrange and readability. Pick a layout for the bird's-eye view (grid, or layered left-to-right / top-to-bottom) and drag boxes there in Edit mode, saved with the board; draw arrows straight, bent round boxes or curved; colour them by protocol with a key, or give any connection its own colour; draw any arrow by hand in Edit mode, draw.io style — drag its line, its runs or corners, add and remove corners, and drag either end round its box; and click an arrow or a box to highlight it and what it connects. Board files gain `layout`, `edgeStyle`, `edgeColors`, an element's `birdsEye` and a relation's `color` and `route`.

- [#46](https://github.com/lakshmaji/yv/pull/46) [`2d70db7`](https://github.com/lakshmaji/yv/commit/2d70db756d066096710bb69e8191c3f694482085) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: style each arrow, Excalidraw style. Selecting an arrow opens a floating panel with its colour, stroke width (thin, bold, extra bold), stroke style (solid, dashed, dotted), its own shape (straight, curved or elbow, overriding the board's) and the head at each end (none, arrow, triangle, dot or bar). Board files gain a relation's `strokeWidth`, `strokeStyle`, `edgeStyle`, `startHead` and `endHead`.

  Fixed in the macOS and Linux app: dragging a box no longer selects its text instead of moving it, and dragging a component from the palette onto the canvas adds it where it is dropped (it did nothing there before). Components can now also be dragged from the palette into the bird's-eye view: onto a frame to go inside it, or onto the board for the top level. In Edit mode a tool strip on the canvas adds a Line tool (`L`): press on a box and drag to another to connect them, in the level view or bird's-eye.

- [#50](https://github.com/lakshmaji/yv/pull/50) [`5b7d1d3`](https://github.com/lakshmaji/yv/commit/5b7d1d31db09a588d6380b54d2e20f42ca327e32) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Auto arrange a board with ELK, and draw arrows as buses. **Arrange → Auto arrange** lays out what's on screen in one undoable step, so arrows run one way with few crossings: the open level, plus the inside of every box you've expanded, or, in bird's-eye, every level at once with frames around their contents. The new **Bus** arrow style bends arrows at right angles and bundles them: every arrow going into a box from the same side runs along one shared trunk, then fans out to its own spot on that box, so a busy service reads as one tidy bundle. Pick it for the whole board in Arrange or for a single arrow in its style panel. Dragging part of a bus arrow lets you reshape that one by hand.

- [#38](https://github.com/lakshmaji/yv/pull/38) [`0343501`](https://github.com/lakshmaji/yv/commit/0343501b82a2ea45cc80028f769728fe43c68ee0) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Add a bird's-eye view to the Board tab. **⊞ Bird's-eye** in the toolbar shows every level of a board at once: each group is drawn as a frame around what's inside it, all the way down to the leaves, and each depth has its own dashed or dotted border so you can see which frame a box belongs to. Click a box to select it; double-click to open that spot in the level view, or press `Esc` to go back. Replays play in it too.

- [#40](https://github.com/lakshmaji/yv/pull/40) [`174cbba`](https://github.com/lakshmaji/yv/commit/174cbba08a52e1547de1d40ec1f4b34dfcad6c4a) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: fold away the left (boards and components), right (inspector) and bottom (replay) panels from buttons in the board toolbar, and yv remembers your choice.

- [#37](https://github.com/lakshmaji/yv/pull/37) [`2ff9d4a`](https://github.com/lakshmaji/yv/commit/2ff9d4a90f7b00b37dddfb048fd6f5661bff82da) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Draw your own logos and icons in the Board tab. The new Designs panel opens a canvas with a pen, text, select and eraser tools, colours, a background, undo and live icon-size previews. Designs are saved as strokes and text, so you can reopen and change them. Use a design as a component's picture, and every box drawn from that component updates when you redraw it.

- [#42](https://github.com/lakshmaji/yv/pull/42) [`de64794`](https://github.com/lakshmaji/yv/commit/de647944ad00aa1ac30af7bd286b3d14247803b6) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: a "Clients & devices" group in the palette — desktop computer, web browser, Android phone, tablet, iPad and payment terminal — and a Person drawn as a line-art user. The icons are yv's own line art.

- [#49](https://github.com/lakshmaji/yv/pull/49) [`64ccf93`](https://github.com/lakshmaji/yv/commit/64ccf938ea359137d855b0517140474fb53a2e71) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Expand a box in place on the Board tab. In the level view, right-click a box that has something inside it (or Control-click on a Mac) and choose **Expand**: it opens where it is, showing its children as they sit on their own level, and the boxes beyond it move aside to make room. Expand as many boxes as you like, one at a time, including boxes inside an open one, and right-click again to collapse. Arrows go to the child they really end at. In Edit mode you can drag and connect the children as you would on their own level. What is expanded is not saved, and the bird's-eye view is unchanged.

- [#36](https://github.com/lakshmaji/yv/pull/36) [`daac004`](https://github.com/lakshmaji/yv/commit/daac00459468cc21bbd2a430ec97c16c7d412d23) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board components now show their real icons — S3, Cognito, ALB and the rest — and the palette groups them by provider and category, with AWS in its own group. Each board can switch between cards and icon-only boxes, like an architecture diagram. You can also make your own components under **My components**: give one a name, a kind, your own picture (SVG, PNG, JPEG or WebP) and the behaviour it starts with, and it places, draws and replays like a built-in one. Your components are kept in yv's folder on your computer. When you export a board that uses them, yv warns you that the pictures stay behind. Bundled icons come with their licences in `NOTICE.md`.

- [#45](https://github.com/lakshmaji/yv/pull/45) [`4fbc873`](https://github.com/lakshmaji/yv/commit/4fbc8739a02ac9692d629871e3c29d21e49aba04) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: colour your boxes. "Use fill colour" in the toolbar fills every component with its own colour (its badge's); containers and icon style stay unfilled. Selecting a box opens a floating panel at the canvas's left, Excalidraw style, whose stroke and background swatches and picker for any colour override that one box. Text stays readable on light fills. Board files gain the board's `fillComponents` and an element's `fill` and `stroke`.

- [#39](https://github.com/lakshmaji/yv/pull/39) [`114beba`](https://github.com/lakshmaji/yv/commit/114bebaa32548b953c39d170fb02c30a026e09ce) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: NATS in the component catalog, consumer groups on fan-out subscribers (members of one group share each message, like a NATS queue group), and replays that show consumers working in parallel.

- [#43](https://github.com/lakshmaji/yv/pull/43) [`879358f`](https://github.com/lakshmaji/yv/commit/879358feb64ed176a82d90f827dfe13e98455953) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: two new palette groups. **Kubernetes** has a component for each object — pod, deployment, replicaset, statefulset, daemonset, job, cronjob, autoscaler, service, ingress, endpoints, network policy, configmap, secret, volumes and claims, storage class, namespace, nodes, API server, CRD, service account, role and role binding — each with its Kubernetes icon. **Tech stack** has languages (Go, HTML, CSS, JavaScript, TypeScript, Python, Java, Kotlin, Swift, C#, C, C++, Rust, Ruby, PHP, Dart, Scala, Elixir), runtimes and frameworks (Node.js, Deno, Bun, .NET, React, Vue, Angular, Svelte, Solid, Next.js, Django, Flask, FastAPI, Spring, Laravel, Express, NestJS, Flutter, GraphQL) and MySQL, MongoDB and SQLite, with their logos.

- [#34](https://github.com/lakshmaji/yv/pull/34) [`d6c98d0`](https://github.com/lakshmaji/yv/commit/d6c98d0dd0b31c38425e056a1fb177c5b4e25f1c) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Add **yv board**, a second tab (`⌘2`) for designing systems as C4 models and replaying requests through them. Open a board on its top level and click down through containers and components to code; build from prebuilt AWS and generic components; attach transforms to the board, any box, any connection or any workflow; then run a workflow and step through it packet by packet with play, pause, step back and forward, scrubbing and a packet diff at every hop. Boards are stored in an embedded Postgres (PGlite) and export to and import from YAML ([format](https://github.com/lakshmaji/yv/blob/main/docs/board.md)).

### Patch Changes

- [#51](https://github.com/lakshmaji/yv/pull/51) [`36d7e75`](https://github.com/lakshmaji/yv/commit/36d7e7570d466fd0e1be7afcbedd5e5316d2dcd4) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: in the bird's-eye view, boxes and frames now drag up and left as freely as right and down. Drag a component past the top or left edge of its frame and the frame grows that way to hold it; a top-level frame can go above or left of the rest of the board. Board files accept a negative `birdsEye` position.

- [#44](https://github.com/lakshmaji/yv/pull/44) [`5a18435`](https://github.com/lakshmaji/yv/commit/5a184350418f96c2447064e066f84f3b7178e2e6) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board: cards no longer print their C4 level ("COMPONENT", "CONTAINER") beside the icon, which took room and read like part of the name. The level is in the inspector, as a badge at the top, and in the card's tooltip.

- [#47](https://github.com/lakshmaji/yv/pull/47) [`bc1415a`](https://github.com/lakshmaji/yv/commit/bc1415a5ee5f8790dc7af27269494a2bdd513ec8) Thanks [@lakshmaji-till](https://github.com/lakshmaji-till)! - Board fixes from review:
  - Folding a Board panel no longer touches your other settings, and saving Settings keeps your folded panels.
  - An older build that can't open your boards now moves the file aside before saving, rather than replacing it.
  - A board file with a key this build doesn't know is now refused, rather than imported with that key dropped.
  - Big boards arrange, route and replay much faster.
  - In bird's-eye view, a dragged or dropped box stays under the pointer.
  - Escape cancels an arrow being drawn.
  - Space presses the focused button instead of toggling replay.
  - An arrow's corners and ends can be moved from the keyboard.
  - Each use of a colour picker is now one undo step.
  - Secondary text on a filled box stays readable.
  - The toolbar and the arrow panel fit small windows.

## 0.5.0

### Minor Changes

- [#21](https://github.com/lakshmaji/yv/pull/21) [`aa8444c`](https://github.com/lakshmaji/yv/commit/aa8444cf6717f8345e0a11073bf9ef31ed1024bd) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Add optional Sentry-backed crash and error reporting, off by default and only enabled in release builds where the DSN secret is configured. Background goroutines and the frontend render tree now recover from panics/crashes instead of taking the whole app down silently.

## 0.4.0

### Minor Changes

- [#20](https://github.com/lakshmaji/yv/pull/20) [`6b1481d`](https://github.com/lakshmaji/yv/commit/6b1481d64279b2f27ef9c018624a6bbe2306b412) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Add an optional markdown description to commands, editable in the edit modal and readable from a preview icon on the row.

### Patch Changes

- [#18](https://github.com/lakshmaji/yv/pull/18) [`300f632`](https://github.com/lakshmaji/yv/commit/300f632a333ed0e0a3c667e07077d837af11323c) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Windows updates now install themselves.

  The updater could always replace a running `yv.exe` — rename it aside, unpack the
  release zip over the install directory, relaunch, sweep the leftover on the next
  launch. It never got to: the installer put yv in Program Files, the app runs
  unelevated, and so the check that yv can write to its own directory failed. The
  update dialog reported that honestly and offered the releases page instead, which
  is the screen every Windows user has been seeing.

  The installer is now per-user — `%LOCALAPPDATA%\Programs\yv`, no UAC prompt, its
  Add/Remove Programs entry under `HKCU`. That directory is writable by the account
  that runs yv, so the dialog offers Download and Restart like every other platform.

  Run the new installer once; updates after that are in-app.

## 0.3.0

### Minor Changes

- [#11](https://github.com/lakshmaji/yv/pull/11) [`2602e2f`](https://github.com/lakshmaji/yv/commit/2602e2f0cd96a33ae02be0ebaf760992e7d07ab3) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Commit a `yv.yaml` to a repository and yv can find it.

  Export is now YAML only, and writes `yv.yaml` by default — a file meant to live at a
  repo root rather than sit in a downloads folder. Point yv at the folder your code
  lives in (Settings → Project scanning) and it searches the sub-folders in the
  background, skipping dependency trees and build output, then asks about any config
  that is new or has changed since you last answered.

  Importing a config whose `id` matches a project you already have **replaces** it, so
  pulling a colleague's change gives you their command list including what they removed.
  Nothing is imported without you agreeing, and the review dialog shows every command in
  the file — including pre- and post-hooks — before you do. Importing never runs
  anything. Every import is recorded in a history you can read from the same dialog.

  The format is documented in [docs/yv-yaml.md](./docs/yv-yaml.md).

  Also fixes three pre-existing defects found on the way: `projects.json` and
  `settings.json` were written non-atomically, so a crash mid-write could lose every
  project; concurrent updates to `projects.json` were not serialised, so two saves could
  discard one another; and the peer-discovery node raced on its context when discovery
  was stopped and restarted.

  Files written by older versions still import — their lowercased keys are read as
  before.

## 0.2.2

### Patch Changes

- [#6](https://github.com/lakshmaji/yv/pull/6) [`1fe6a20`](https://github.com/lakshmaji/yv/commit/1fe6a205fe8b51f9d60ff09f006f954daa6cfadf) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Fixed device discovery on macOS, which stopped finding anything after 0.2.0.

  The macOS app bundle had picked up a `NSBonjourServices` entry naming the wrong
  kind of service. That key restricts an app to the service types it lists, so an
  entry that matches nothing stops the app announcing itself and browsing for
  others — in both directions, which is why a Mac and a Linux machine that used to
  find each other went quiet at the same moment.

  Reverted along with the rest of the change it shipped in: the Windows installer
  no longer adds firewall rules, and the "found, but not reachable" wording in the
  no-devices dialog is gone for now. The firewall diagnosis those were built on was
  never actually measured, and on the affected Mac the firewall was switched off
  the whole time.

## 0.2.1

### Patch Changes

- [#4](https://github.com/lakshmaji/yv/pull/4) [`c9a6148`](https://github.com/lakshmaji/yv/commit/c9a6148d20c3165a772634e5724c9c433a4a4727) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Fix releases publishing no installers.

  `v0.2.0` was a bare tag: the DMG, Windows installer, `.deb` and AppImage were all
  built, but nothing ever attached them. The tag was pushed with the automatic
  `GITHUB_TOKEN`, and GitHub suppresses workflow triggers for that token, so the
  build workflow never saw the tag — and the job that pushed it exited 0, so the
  failure was invisible.

  Tagging now runs through `changesets/action` with a `RELEASE_TOKEN`, which also
  opens the Release with the changelog entry as its body; the build workflow uploads
  the installers onto it. The hand-rolled versioning shell and both `workflow_dispatch`
  triggers are gone.

## 0.2.0

### Minor Changes

- [#1](https://github.com/lakshmaji/yv/pull/1) [`075bc10`](https://github.com/lakshmaji/yv/commit/075bc107f9c350f5845f9677cb307fa6fbacc462) Thanks [@lakshmaji](https://github.com/lakshmaji)! - Proper installers, and a fix for device sharing between machines that both
  have a firewall.

  **Windows now has an installer.** It puts yv in Program Files with a
  Start-menu entry and an uninstaller, installs the WebView2 runtime if it is
  missing (without which the app started and died with no window), and allows
  yv through Windows Firewall on private networks. The portable `.zip` is
  still there for anyone who would rather not install anything.

  **The macOS disk image now shows what to do with it** — yv beside an
  Applications shortcut, so it gets dragged somewhere it can update itself
  from. Opening it and double-clicking used to run yv off the disk image,
  which then refused every update.

  **Device sharing works between two firewalled machines.** Sharing needs to
  accept incoming connections, and two computers that both block them could
  find each other and never connect — each worked fine against a third
  machine, which made it look like one of them was broken. When it still
  cannot connect, the Discovery view now says so and names the fix, instead of
  reporting an empty network.

  The app icon is no longer the stock Wails placeholder, and on Windows the
  Help and View menus show real shortcut names instead of `Ctrl+OEM2`.

- [`1a2f554`](https://github.com/lakshmaji/yv/commit/1a2f5542e02a8374de960c4b957cc37f1a19d971) Thanks [@lakshmaji](https://github.com/lakshmaji)! - yv can now update itself. It checks GitHub for new releases, verifies the
  download against an RSA signature before trusting it, and installs it — on
  macOS, Windows, and the Linux AppImage. Package installs are told to use
  their package manager rather than offered a download that would not apply.

  Check from Help → Check for Updates…, or from About. A quiet check also runs
  a few seconds after launch and only speaks up when there is something to say.

- [`a9a3957`](https://github.com/lakshmaji/yv/commit/a9a39574b445b7f80b5cf018cf29ad9550318ca4) Thanks [@lakshmaji](https://github.com/lakshmaji)! - About now shows which version you are running. A build that skipped the
  Makefile reports `dev`, which is the honest answer rather than a blank.
