# Features

A visual tour of what yv can do.

---

## Board — design a system, replay a request through it

The **Board** tab (`⌘2`; `⌘1` goes back to Commands) is a C4 system designer.
A board opens on its top level — people and systems. Click a box to open it and
see the containers inside, then the components inside those, down to code;
breadcrumbs and `Esc` go back up.

- **In a browser.** The board also builds as a web page for any static host,
  with no commands tab. Boards are saved in that browser; export one to keep a
  copy as a file, the same file the app imports.
- **Projects and folders.** Boards are kept in projects, and a project can hold
  folders inside folders. With no board open the tab is a grid: your projects,
  and inside one its folders and boards, each with a small picture of its top
  level. The left panel lists the open project the same way, and the
  breadcrumbs run from **Projects** down to the level you are on. Inside a
  diagram that panel holds the components instead. Its rows show
  rename and delete when pointed at or tabbed to. Rename,
  duplicate, move and delete (it asks first, and says what goes with it) from
  the cards; a folder moves with everything in it, into another folder or out
  as a project of its own. Two projects, or two folders side by side, cannot
  share a name. Duplicating a project or folder copies everything
  in it and asks what to call the copy — which is how to start a new version of
  a whole architecture: keep it as a project, or move it into the original. An
  empty folder
  offers a blank board and the two samples. Boards you already had are in a
  project called **My boards**. These projects belong to the Board; the ones on
  the Commands tab are separate.
- **Component versions.** Every component is "version 1". **New version** — in
  the inspector, or right-click a box in the level view — copies the one shown
  so you can revise it: its details, everything inside it, the connections it
  makes and the workflows that start inside. Calls into it stay on the board,
  whichever version is drawn. Name a version after what changed, switch from
  the inspector, and a replay re-runs against the one picked. A box with more
  than one version, or a name of its own, wears it as a badge. Versions are
  saved in the board file, which an older yv refuses rather than drop them.
  Past runs say which versions they went through. For a new version of a whole
  architecture, duplicate its project or folder.
- **Duplicate a box.** In the inspector, or right-click in the level view. The
  copy goes beside the original with everything inside it and the connections
  among them, ready to be named; its versions, the workflows that start in it
  and its connections to the rest of the board stay with the original.
- **Find a component.** `⌘F`, or the magnifier in the toolbar, lists the boxes of every
  level by name, type, technology or description. `↵` takes you to one: its
  level opens if it is not on screen, and it is selected.
- **Prebuilt components.** A palette of AWS services (Route 53, CloudFront, WAF,
  API Gateway, ALB/NLB, EKS, ECS, Lambda, RDS, DynamoDB, ElastiCache, S3, SQS,
  SNS, EventBridge, Kinesis, MSK, Cognito, Step Functions…) and generic ones
  (Traefik, Nginx, HTTP/gRPC services, WebSocket gateways, workers, cron jobs,
  Kafka, RabbitMQ, Redis, Postgres, OIDC), plus the clients a request starts
  from — a user, desktop, web browser, Android phone, tablet, iPad and payment
  terminal, drawn as line art. Kubernetes has one component per object —
  pod, deployment, statefulset, service, ingress, configmap, secret, volume
  claim, namespace, node, RBAC and more — so a pod and the secret it mounts
  are told apart at a glance; and a **Tech stack** group carries languages
  (Go, HTML, CSS, JavaScript, TypeScript, Python, Java, PHP, Rust, C#…),
  runtimes and frameworks (Node.js, .NET, React, Vue, Django, Spring,
  Laravel…) and databases with their logos. Drag one onto the board; it arrives
  with sensible behaviour — a cache looks up, a queue enqueues, Cognito checks
  the token. Components carry their real icons, grouped by provider and
  category; each board can be drawn as **cards** or as **icons only**, like an
  architecture diagram.
- **Your own components.** "My components" in the palette: give one a name, a
  kind, a picture of your own (SVG, PNG, JPEG or WebP) and the behaviour it
  starts with, and it places, draws and replays like a built-in. They are kept
  in yv's folder on your computer; exporting a board that uses them tells you
  the pictures stay behind.
- **Draw your own logos and icons.** The Designs panel opens a drawing canvas
  with a pen, text, select and eraser, colours, a background and undo. Designs
  are kept as strokes and text, so you can come back and change them; use one
  as a component's picture and every box drawn from it updates when you do.
- **Bird's-eye view.** ⊞ Bird's-eye in the toolbar shows every level at
  once: each group is a frame round what is inside it, down to the leaves,
  with a different dashed or dotted border at each depth. Click to select,
  double-click to open that spot in the level view, `Esc` to go back. In Edit
  mode drag a box (or a frame by its name strip) to rearrange; that is saved
  and never moves anything in the level view. Drag a component from the
  palette onto a frame to put it inside that frame, or onto the board for the
  top level; it is drawn where it was dropped and placed beside the others on
  its level in the level view. Replays play in it too.
- **Expand a box in place.** In the level view, right-click a box that has
  something inside it (or Control-click on a Mac) and choose Expand: it opens
  where it is, as a frame round its children laid out as on their own level,
  and the boxes beyond it move aside on screen to make room. Open as many as
  you like, one at a time — a child inside an open box can be expanded too —
  and right-click again to collapse. An arrow goes to the deepest box you can
  see that holds its end: the child itself, or the collapsed box it sits in.
  In Edit mode the children can be dragged and connected as on their own
  level, and a component dropped on an open box goes inside it. What is open
  is not saved in the board, and bird's-eye is unchanged.
- **Arrange.** The toolbar's Arrange menu picks a layout (grid, or layered
  left-to-right / top-to-bottom so callers come before what they call), can
  lay the open level out that way, and resets dragged boxes. **Auto
  arrange** lays out what is on screen with ELK (the Eclipse Layout Kernel),
  in one undoable step: in the level view the open level and the inside of
  every box expanded in place, in bird's-eye every level at once, nested. Arrows can be
  straight, bent (right angles round the boxes, parallel runs spread apart),
  curved, or a bus (bent, with every arrow into one box sharing a trunk and
  fanning out to its own port, so a busy box reads as one bundle), coloured by protocol family with a key in the corner; any
  connection can take its own colour in the inspector. In Edit mode an
  arrow can be drawn by hand, the way diagram editors do it: press its line
  and drag it; a selected arrow shows a handle on each run (bent arrows) or
  each corner, with a "+" half way along each span to add one (straight and
  curved; double-click a corner to remove it), and a handle at each end to
  drag round its box to any side. Every handle also works from the
  keyboard: Tab to it, arrow keys move it (Shift for one unit), Enter on a
  "+" adds a corner, Delete removes one. Saved per connection; **Reset route** in
  the inspector, or **Reset drawn arrows** in Arrange, hands it back to
  automatic. All of it is saved with the board and exported in its YAML.
- **Box style.** **Use fill colour** in the toolbar fills every component
  with its own colour (the one its badge has); containers — boxes that hold
  other boxes — stay unfilled. It is on by default in icon style and off in
  card style, until you set it. Select a box and
  a floating panel opens at the canvas's left, Excalidraw style, for that one
  box: stroke and background swatches, the default (↺), a picker for any
  colour, a transparent background, and round or sharp corners. In icon style
  the background colours the icon itself (a picture gets it as a plate behind
  the art).
  Text on a light fill turns dark so it stays readable. Saved with the board
  and in its YAML. **Style ▾** folds the panel away (and the arrow one) when it
  covers the diagram.
- **Highlight.** Click an arrow to pick it and the two boxes it joins out of
  the rest; select a box to light every arrow in and out of it. A click on
  empty canvas lets go of either; `Esc` lets go of an arrow (on a box it goes
  up a level instead).
- **Line tool.** In Edit mode a small toolbar at the top of the canvas holds
  Line (`L`): press on a box and drag to another to connect them — in the
  level view or in bird's-eye, where boxes have no connection dot, and onto a
  frame by its name strip. Its heads, colour and shape are the arrow panel's.
  `L` also works from View mode and switches to Edit; after one line it is
  put down with the new line selected, and a second click, `Esc` or `V` puts
  it down too.
- **Arrow style.** Select an arrow and a floating panel opens at the canvas's
  left, Excalidraw style: its colour (the protocol's, a swatch, or any
  colour), stroke width (thin, bold, extra bold), stroke style (solid,
  dashed, dotted — async arrows start dashed), its own shape (straight,
  curved or elbow, whatever the board uses) and the head at each end (none,
  arrow, triangle, dot or bar). Saved with the board and in its YAML.
  In Edit mode each type has its own points to drag: a straight arrow its
  two ends, with a faded dot half way that adds a sharp corner; a curved
  arrow the same, with the dot on the curve and the curve bending smoothly
  through it; an elbow arrow its ends and a handle on every run. Changing
  an arrow's type starts it on that type's own path.
- **Connections** between the two things that actually talk, however deep; at
  higher levels they roll up to the boxes you can see.
- **Transforms anywhere** — on the board, any box at any level, any connection
  or any workflow: declarative ops (set a header, check auth, cache lookup,
  route by weight, enqueue, fan out, delay, fail, rate-limit…) or a JavaScript
  snippet, run in a sandboxed worker.
- **Workflows, replayed packet by packet.** Define a request and where it
  enters, press Run, and step through every hop like a time-travel debugger:
  play, pause, resume, step back and forward, scrub, change speed, loop, jump
  to any frame. The inspector shows the packet at that frame, what changed and
  which transform changed it. Edit a transform mid-replay and the replay
  re-runs, keeping your place. Runs are saved and can be reopened.
- **Parallel consumers.** Publish to NATS, Kafka, SNS or EventBridge and every
  subscriber gets the event on its own lane; give subscribers a shared
  consumer group and they compete for it instead, like a NATS queue group.
  The replay runs in simulated time, so consumers working at once are drawn at
  once — the stepped packet with a halo, every other running lane as a dot.
- **Fold the panels away.** The buttons in the top corners of the board hide
  the folders and components list, the inspector and the replay panel (play
  controls included), giving the canvas the room. yv remembers which are
  folded. Drag a panel's inner edge to resize it, or focus the edge and use
  the arrow keys; double-click it to go back.
- **Export and import** boards as YAML — see the [board format](./docs/board.md).

On webviews that support Chrome's HTML-in-Canvas API the boxes are drawn into
the canvas; elsewhere (WebKit on macOS and Linux today) the same boxes are laid
over it as HTML. Hovering the zoom readout says which one you are on.

---

## Device discovery and sharing

yv finds other yv instances on the same local network over mDNS. Nearby devices appear as dinosaurs on a procedurally generated island map, surveyed by a scanning drone.

No cloud account, no relay server — peer-to-peer on your LAN only.

![Device discovery map](./.github/assets/device-discovery.png)

![No devices found state](./.github/assets/no-devices.png)

### Connect by code

Tap a dinosaur to start sharing. The sending device draws an 8-character code and displays it large. You read it out; the other person types it into their device. Only the hash crosses the wire — typing the code locally is the only way to connect; replaying the hash alone does not open a connection. Requests expire after 2 minutes if unanswered, and are dropped after 5 wrong attempts. If a second device asks while one request is on screen, it waits its turn. Cancelling on the sending device also closes the prompt on the other.

Connections last 15 minutes, extended automatically while a transfer is in progress.

![Connection flow](./.github/assets/connection.png)

### Send project config

Once connected, send one project or your entire config. The other device gets a prompt and accepts it. Their commands are immediately ready to run.

![Share projects](./.github/assets/share-projects.png)

### Send files

Send arbitrary files — 500 MB per file, 1 GB total per transfer, and 64 files per transfer. Progress is shown live on both ends. Files land in `~/Downloads/yv-received` (macOS / Linux) or the equivalent on Windows, never overwriting existing files.

![Share files up to 500 MB](./.github/assets/share-files-500mb.png)

---

## Projects and commands

Organise your shell commands into projects. Each project has a folder path and a list of commands. Commands are further grouped (e.g. Android, iOS, Backend) — the middle column lets you filter by group. Double-click a group (or its ✎) to rename it; its commands and folder go with it.

Click **Run** on any command. Output streams live into a collapsible inline terminal per row.

![Projects and commands](./.github/assets/projects.png)

![Commands with live terminals](./.github/assets/sample.png)

---

## Environment variables

Each project can hold named environments — `local`, `staging`, `prod`, or whatever you call them. Each environment is a set of key/value pairs injected into every command run. A value may span several lines, such as a private key.

Values are masked by default. Switch environments from the project header — the active one is shown with a colour you pick, so a `prod` environment is unmistakable at a glance.

Secrets live in a separate file (`environments.json`, mode 0600) and never appear in exported project config.

![Environment variables](./.github/assets/cmd-environment.png)

---

## Shortcuts — run sequences with one click

A shortcut is a named list of commands that run in order. If any step fails, the rest are skipped.

Each shortcut card shows step pills that update live: running → ok / failed / skipped, and while it runs its Run button becomes **Stop**, which stops the current step and skips the rest. Use shortcuts to wire together build, install and launch steps into one button. Deleting a command takes it out of the shortcuts that run it; one left with nothing cannot be run until it is edited.

![Shortcuts](./.github/assets/shortcuts.png)

![Compose shortcuts and workflows](./.github/assets/compose-shortcuts-workflows.png)

---

## Spotlight search

`⌘K` or `⌘F` opens a global search over every command in every project. Matches on label, shell text, group, project name, and pre/post hook contents. On an open board, `⌘F` finds a component instead.

Keyboard navigation: `↑` / `↓` to move, `↵` to reveal the command in its project, `⌘↵` to reveal and run immediately.

![Spotlight search](./.github/assets/search.png)

---

## Dashboard

`⌘D` (`Ctrl+Shift+D` on Windows and Linux) opens a dashboard with peak memory, peak CPU, run counts, a memory profile (typical against peak), and an activity heatmap showing which commands you actually run.

Metrics collection is **off by default**. Turn it on in Settings if you want it.

![Dashboard stats](./.github/assets/stats.png)

![Command usage heatmap](./.github/assets/stats-usage.png)

---

## What's in a command

Each command can have:

- **Label** — the name shown in the UI
- **Description** — notes in markdown. `⌘B` and `⌘I`, like the buttons above the field, make the selection bold or italic, and take it off again
- **Command** — one line or several; the first line that fails ends the run
- **Group** — which column it lives in
- **Working directory** — overrides the project path (also settable per group); a relative one, such as `web`, is inside the project's folder
- **Pre-hooks** — shell commands that run before the main command (e.g. `direnv exec .`); one that exits non-zero stops the run
- **Post-commands** — run one after another once the command has started, alongside it (to seed a server, say), each with a timeout; skipped if it fails or is stopped
- **Interactive mode** — reveals a stdin field while the command is running; Enter sends text, Ctrl+C sends interrupt, Ctrl+D sends EOF
- **Live resource badge** — CPU and memory usage updated every 3 seconds. The bar along the bottom shows the same for yv and all commands; **Settings → Status bar** hides it, and yv then measures nothing (no badges either) unless usage metrics are on
- **Exit status and duration** — once it ends, its output says how it went and how long it took

**Duplicate** in a command's editor adds what the form shows as a new command
after it, and opens the copy with its name selected. The original stays as it was.

---

## Export and import

Export any project as a [`yv.yaml`](./docs/yv-yaml.md) and commit it to your repo. Saved in the project's folder, its paths are written relative, so it works wherever the repo is cloned. Your teammates import it — by hand, or from the review of a scan of their projects folder — and get the same commands and non-secret settings, one click to run. The scan offers a changed file again, and importing it there replaces the project with the same `id`, so their list stays current as yours changes; importing by hand only adds a project that is not there yet. When a scan finds two files with one `id`, as in two clones of a repo, only one of them can be ticked.

Environments are always excluded from exports, so a config you share carries no secrets.

---

## Window on Linux

There is no system title bar or menu bar on Linux. Settings, help, minimize,
maximize and close sit in the app's top-right corner; the menu's other entries
(dashboard, scan, shortcuts, updates, about, GitHub) are under **?**. Drag the
empty strip above a column's header to move the window, double-click it to
maximize, and drag any edge to resize.

## Keyboard shortcuts

`⌘/` opens a rendered keyboard layout showing every shortcut the app understands.

| Shortcut | Action |
|---|---|
| `⌘1` / `⌘2` | Commands / Board |
| `⌘B` | Show or hide the sidebar (on the Board, its boards and components) |
| `⌘K` or `⌘F` | Open Spotlight search (`⌘F` on an open board finds a component) |
| `⌘D` (`Ctrl+Shift+D` on Windows and Linux) | Open Dashboard |
| `⌘,` | Open Settings |
| `⌘/` | Show keyboard shortcuts |
| `⌘↵` or `⌘S` | Save the open editor: a command, a shortcut, settings, environments, a component or a design |
| `Esc` | Close any modal or Spotlight |

---

## Settings

`⌘,` opens Settings. From there:

- **Your device name** — what nearby devices call you on the discovery map. Defaults to your hostname.
- **Metrics** — toggle collection and set retention period.
- **Sounds** — add audio clips that play when a dinosaur is clicked on the discovery map.
- **Drone** — choose which airframe surveys the island and add rotor / crash sounds.

**Updates** need no setting: yv looks for a new version shortly after it starts
and offers it, and installs nothing until you say so. **Help → Check for
Updates** looks again.
